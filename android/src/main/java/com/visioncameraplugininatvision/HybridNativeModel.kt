package com.visioncameraplugininatvision

import android.graphics.Bitmap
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

  /** Only used by predictFrame, which is synchronized. */
  private val yuvConverter = YuvConverter()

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

  private fun requireImageClassifier(): ImageClassifier = imageClassifier ?: throw RuntimeException("This model has been disposed.")

  private fun requireGeoClassifier(): GeoClassifier =
    geoClassifier
      ?: throw RuntimeException("Geomodel scoring requested but the model was created without a geomodelPath")

  /**
   * Sets the scores of the geomodel at the location for the next classification, or none without a
   * location.
   */
  private fun setGeomodelScores(
    classifier: ImageClassifier,
    location: NativeLocation?,
  ) {
    val scores =
      location?.let { requireGeoClassifier().predictionsForLocation(it.latitude, it.longitude, it.elevation) }
    classifier.setGeomodelScores(scores)
  }

  /**
   * Classifies what [crop] returns for a crop ratio and a size, and recycles it.
   *
   * @throws RuntimeException with the message [unreadable] when the vision model fails
   */
  private fun classify(
    classifier: ImageClassifier,
    cropRatio: Double?,
    commonAncestor: Boolean,
    unreadable: String,
    crop: (cropRatio: Double, size: Int) -> Bitmap,
  ): List<Prediction> {
    val input = crop(cropRatio ?: 1.0, ImageClassifier.DIM_IMG_SIZE_X)
    return try {
      classifier.classifyBitmap(input, commonAncestor)
    } finally {
      input.recycle()
    } ?: throw RuntimeException(unreadable)
  }

  /**
   * The result of the last classification of a frame or an image. [taxa] are the taxa of the best
   * branch, or all taxa for the common ancestor, which is found among all of them.
   */
  private fun classificationResult(
    classifier: ImageClassifier,
    taxa: List<Prediction>,
    commonAncestor: Boolean,
    bestBranchLeafScore: Double?,
    startTime: Long,
  ): NativeResult =
    nativeResult(
      predictions = if (commonAncestor) taxa else taxa.filter { it.score > CONFIDENCE_THRESHOLD },
      topLeafCombinedScore = classifier.topLeafCombinedScore?.toDouble(),
      bestBranchLeafScore = bestBranchLeafScore,
      startTime = startTime,
    )

  private fun nativeResult(
    predictions: List<Prediction>,
    topLeafCombinedScore: Double?,
    bestBranchLeafScore: Double?,
    startTime: Long,
  ): NativeResult =
    NativeResult(
      predictions = predictions.mapNotNull { it.toNativeTaxonPrediction() }.toTypedArray(),
      topLeafCombinedScore = topLeafCombinedScore,
      bestBranchLeafScore = bestBranchLeafScore,
      // Time elapsed on the native side; in seconds
      timeElapsed = (SystemClock.uptimeMillis() - startTime) / 1000.0,
    )

  @OptIn(ExperimentalGetImage::class)
  @Synchronized
  override fun predictFrame(
    frame: HybridFrameSpec,
    options: NativeFrameOptions,
  ): NativeResult {
    val startTime = SystemClock.uptimeMillis()
    val classifier = requireImageClassifier()

    classifier.setFilterByTaxonId(options.filterByTaxonId?.toInt())
    classifier.setNegativeFilter(options.negativeFilter ?: false)
    setGeomodelScores(classifier, options.location)

    val bestBranch =
      classify(
        classifier,
        options.cropRatio,
        commonAncestor = false,
        unreadable = "Could not read the image of the frame",
      ) { cropRatio, size ->
        BitmapUtils.cropCenterAndScale(frame.toImage(), yuvConverter, cropRatio, size)
      }
    return classificationResult(
      classifier,
      bestBranch,
      commonAncestor = false,
      // Also when it is too low for the leaf to be predicted
      bestBranchLeafScore = bestBranch.lastOrNull()?.score,
      startTime = startTime,
    )
  }

  override fun predictImage(options: NativeImageOptions): Promise<NativeResult> =
    Promise.async {
      synchronized(this@HybridNativeModel) {
        val startTime = SystemClock.uptimeMillis()
        val classifier = requireImageClassifier()

        // What a frame has set does not apply to an image
        classifier.setFilterByTaxonId(null)
        classifier.setNegativeFilter(false)
        setGeomodelScores(classifier, options.location)

        val unreadable = "Could not read the image at ${options.uri}"
        val original = BitmapUtils.decodeFile(options.uri) ?: throw RuntimeException(unreadable)
        val taxa =
          classify(classifier, options.cropRatio, options.commonAncestor, unreadable) { cropRatio, size ->
            val input = BitmapUtils.cropCenterAndScale(original, cropRatio, size)
            // Returns the original when there is nothing to do
            if (input !== original) {
              original.recycle()
            }
            input
          }
        classificationResult(
          classifier,
          taxa,
          options.commonAncestor,
          bestBranchLeafScore = null,
          startTime = startTime,
        )
      }
    }

  override fun predictLocation(location: NativeLocation): Promise<NativeResult> =
    Promise.async {
      synchronized(this@HybridNativeModel) {
        val startTime = SystemClock.uptimeMillis()
        requireImageClassifier()
        val predictions =
          requireGeoClassifier().expectedNearby(location.latitude, location.longitude, location.elevation)
        nativeResult(
          predictions,
          topLeafCombinedScore = null,
          bestBranchLeafScore = null,
          startTime = startTime,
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
