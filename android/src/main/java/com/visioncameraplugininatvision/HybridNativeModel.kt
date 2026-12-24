package com.visioncameraplugininatvision

import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import com.margelo.nitro.camera.HybridFrameSpec
import com.margelo.nitro.core.Promise
import com.margelo.nitro.visioncameraplugininatvision.HybridNativeModelSpec
import com.margelo.nitro.visioncameraplugininatvision.NativeFrameOptions
import com.margelo.nitro.visioncameraplugininatvision.NativeImageOptions
import com.margelo.nitro.visioncameraplugininatvision.NativeLocation
import com.margelo.nitro.visioncameraplugininatvision.NativeModelOptions
import com.margelo.nitro.visioncameraplugininatvision.NativeResult
import com.visioncameraplugininatvision.extensions.toImage
import com.visioncameraplugininatvision.extensions.toNativeTaxonPrediction
import timber.log.Timber
import java.io.File

/**
 * Holds the classifiers of one set of model files until it is disposed.
 */
class HybridNativeModel(
  options: NativeModelOptions,
) : HybridNativeModelSpec() {
  private var imageClassifier: ImageClassifier? = null
  private var geoClassifier: GeoClassifier? = null

  init {
    // In the same order and with the same messages as on iOS
    requireReadable(options.modelPath, "vision model")
    requireReadable(options.taxonomyPath, "taxonomy")
    options.geomodelPath?.let { requireReadable(it, "geomodel") }

    Timber.tag(TAG).d("Initializing classifier: ${options.modelPath} / ${options.taxonomyPath}")
    imageClassifier =
      load(options.modelPath, "vision model", options.taxonomyPath) {
        ImageClassifier(options.modelPath, options.taxonomyPath)
      }
    options.geomodelPath?.let { geomodelPath ->
      Timber.tag(TAG).d("Initializing geo classifier: $geomodelPath / ${options.taxonomyPath}")
      try {
        geoClassifier =
          load(geomodelPath, "geomodel", options.taxonomyPath) {
            GeoClassifier(geomodelPath, options.taxonomyPath)
          }
      } catch (e: Throwable) {
        // Do not leave the image classifier open when the model is not created
        imageClassifier?.close()
        throw e
      }
    }
  }

  private fun requireReadable(
    path: String,
    what: String,
  ) {
    if (!File(path).canRead()) {
      throw RuntimeException("Failed to load the $what at $path")
    }
  }

  private fun <T> load(
    path: String,
    what: String,
    taxonomyPath: String,
    create: () -> T,
  ): T {
    try {
      return create()
    } catch (e: TaxonomyException) {
      Timber.tag(TAG).w("Taxonomy failed to load - $e")
      throw RuntimeException("Failed to load the taxonomy at $taxonomyPath")
    } catch (e: OutOfMemoryError) {
      Timber.tag(TAG).w("Out of memory - Device not supported - classifier failed to load - $e")
      throw RuntimeException("Out of memory")
    } catch (e: Exception) {
      Timber.tag(TAG).w("Classifier failed to load - $e")
      throw RuntimeException("Failed to load the $what at $path")
    }
  }

  @OptIn(ExperimentalGetImage::class)
  @Synchronized
  override fun predictFrame(
    frame: HybridFrameSpec,
    options: NativeFrameOptions,
  ): NativeResult {
    val startTime = SystemClock.uptimeMillis()
    val classifier = imageClassifier ?: throw RuntimeException("This model has been disposed.")

    classifier.setFilterByTaxonId(options.filterByTaxonId?.toInt())
    classifier.setNegativeFilter(options.negativeFilter ?: false)

    val location = options.location
    if (location != null) {
      val geo =
        geoClassifier
          ?: throw RuntimeException("Geomodel scoring requested but the model was created without a geomodelPath")
      classifier.setGeomodelScores(
        geo.predictionsForLocation(location.latitude, location.longitude, location.elevation),
      )
    } else {
      classifier.setGeomodelScores(null)
    }

    val original =
      BitmapUtils.getBitmap(frame.toImage())
        ?: throw RuntimeException("Could not read the image of the frame")
    val input = BitmapUtils.cropCenterAndScale(original, options.cropRatio ?: 1.0, ImageClassifier.DIM_IMG_SIZE_X)
    val bestBranch =
      try {
        classifier.classifyBitmap(input, false)
      } finally {
        if (input !== original) {
          input.recycle()
        }
        original.recycle()
      } ?: throw RuntimeException("Could not read the image of the frame")
    val topLeafCombinedScore = classifier.topLeafCombinedScore

    return NativeResult(
      predictions =
        bestBranch
          .filter { it.score > CONFIDENCE_THRESHOLD }
          .mapNotNull { it.toNativeTaxonPrediction() }
          .toTypedArray(),
      topLeafCombinedScore = topLeafCombinedScore?.toDouble(),
      bestBranchLeafScore = bestBranch.lastOrNull()?.score,
      // Time elapsed on the native side; in seconds
      timeElapsed = (SystemClock.uptimeMillis() - startTime) / 1000.0,
    )
  }

  override fun predictImage(options: NativeImageOptions): Promise<NativeResult> =
    Promise.async {
      synchronized(this@HybridNativeModel) {
        val startTime = SystemClock.uptimeMillis()
        val classifier = imageClassifier ?: throw RuntimeException("This model has been disposed.")

        // What a frame has set does not apply to an image
        classifier.setFilterByTaxonId(null)
        classifier.setNegativeFilter(false)

        val location = options.location
        if (location != null) {
          val geo =
            geoClassifier
              ?: throw RuntimeException("Geomodel scoring requested but the model was created without a geomodelPath")
          classifier.setGeomodelScores(
            geo.predictionsForLocation(location.latitude, location.longitude, location.elevation),
          )
        } else {
          classifier.setGeomodelScores(null)
        }

        val original =
          BitmapUtils.decodeFile(options.uri)
            ?: throw RuntimeException("Could not read the image at ${options.uri}")
        val input = BitmapUtils.cropCenterAndScale(original, options.cropRatio ?: 1.0, ImageClassifier.DIM_IMG_SIZE_X)
        val taxa =
          try {
            classifier.classifyBitmap(input, options.commonAncestor)
          } finally {
            if (input !== original) {
              input.recycle()
            }
            original.recycle()
          } ?: throw RuntimeException("Could not read the image at ${options.uri}")
        val topLeafCombinedScore = classifier.topLeafCombinedScore
        // The common ancestor is found among all taxa
        val predictions =
          if (options.commonAncestor) taxa else taxa.filter { it.score > CONFIDENCE_THRESHOLD }

        NativeResult(
          predictions = predictions.mapNotNull { it.toNativeTaxonPrediction() }.toTypedArray(),
          topLeafCombinedScore = topLeafCombinedScore?.toDouble(),
          bestBranchLeafScore = null,
          // Time elapsed on the native side; in seconds
          timeElapsed = (SystemClock.uptimeMillis() - startTime) / 1000.0,
        )
      }
    }

  override fun predictLocation(location: NativeLocation): Promise<NativeResult> =
    Promise.async {
      synchronized(this@HybridNativeModel) {
        val startTime = SystemClock.uptimeMillis()
        if (imageClassifier == null) {
          throw RuntimeException("This model has been disposed.")
        }
        val geo =
          geoClassifier
            ?: throw RuntimeException("Geomodel scoring requested but the model was created without a geomodelPath")
        val predictions = geo.expectedNearby(location.latitude, location.longitude, location.elevation)
        NativeResult(
          predictions = predictions.mapNotNull { it.toNativeTaxonPrediction() }.toTypedArray(),
          topLeafCombinedScore = null,
          bestBranchLeafScore = null,
          // Time elapsed on the native side; in seconds
          timeElapsed = (SystemClock.uptimeMillis() - startTime) / 1000.0,
        )
      }
    }

  @Synchronized
  override fun dispose() {
    super.dispose()
    imageClassifier?.close()
    imageClassifier = null
    geoClassifier?.close()
    geoClassifier = null
  }

  companion object {
    private const val TAG = "HybridNativeModel"

    /** Taxa of the best branch need a higher score to be predicted. The same as on iOS. */
    private const val CONFIDENCE_THRESHOLD = 0.7
  }
}
