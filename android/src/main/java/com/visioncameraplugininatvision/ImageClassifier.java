package com.visioncameraplugininatvision;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.util.Log;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.util.List;

import timber.log.Timber;

/** Classifies images with Tensorflow Lite. */
public class ImageClassifier {

    /** Tag for the {@link Log}. */
    private static final String TAG = "ImageClassifier";

    /** Dimensions of inputs. */
    private static final int DIM_BATCH_SIZE = 1;

    private static final int DIM_PIXEL_SIZE = 3;

    public static final int DIM_IMG_SIZE_X = 299;
    public static final int DIM_IMG_SIZE_Y = 299;

    private final Taxonomy mTaxonomy;
    private final String mModelFilename;
    private final String mTaxonomyFilename;

    /* Preallocated buffers for storing image data in. */
    private final int[] intValues = new int[DIM_IMG_SIZE_X * DIM_IMG_SIZE_Y];
    private final float[] floatValues = new float[DIM_IMG_SIZE_X * DIM_IMG_SIZE_Y * DIM_PIXEL_SIZE];

    /** An instance of the driver class to run model inference with Tensorflow Lite. */
    private Interpreter mTFlite;

    /** A ByteBuffer to hold image data, to be feed into Tensorflow Lite as inputs. */
    private ByteBuffer imgData;

    private float[][] mGeomodelScores;

    /** Highest combined leaf score of the last classification. */
    private Float mTopLeafCombinedScore = null;

    /**
     * The highest combined (vision x geo, normalized) score of any leaf in the last
     * call to {@link #classifyBitmap}; the vision score if no geomodel scores are set.
     * Read before the taxonomy filters, cuts off or re-normalizes the scores.
     * Null if that classification failed.
     */
    public Float getTopLeafCombinedScore() {
        return mTopLeafCombinedScore;
    }

    public void setFilterByTaxonId(Integer taxonId) {
        mTaxonomy.setFilterByTaxonId(taxonId);
    }

    public Integer getFilterByTaxonId() {
        return mTaxonomy.getFilterByTaxonId();
    }

    public void setNegativeFilter(boolean negative) {
        mTaxonomy.setNegativeFilter(negative);
    }

    public boolean getNegativeFilter() {
        return mTaxonomy.getNegativeFilter();
    }

    public void setGeomodelScores(float[][] scores) {
        mGeomodelScores = scores;
    }

    /** Initializes an {@code ImageClassifier}. */
    public ImageClassifier(String modelPath, String taxonomyPath) throws IOException {
        mModelFilename = modelPath;
        mTaxonomyFilename = taxonomyPath;
        // Read the taxonomy first, so a failure here leaves no interpreter to close
        mTaxonomy = Taxonomy.fromFile(mTaxonomyFilename);

        mTFlite = new Interpreter(loadModelFile());
        imgData =
                ByteBuffer.allocateDirect(
                        4 * DIM_BATCH_SIZE * DIM_IMG_SIZE_X * DIM_IMG_SIZE_Y * DIM_PIXEL_SIZE);
        imgData.order(ByteOrder.nativeOrder());
        Timber.tag(TAG).d("Created a Tensorflow Lite Image Classifier.");
    }

    /**
     * Classifies a frame or an image. Null when the vision model fails.
     *
     * @throws RuntimeException if the vision model does not belong to the taxonomy, or its scores
     *     cannot be combined with the geomodel scores
     */
    public List<Prediction> classifyBitmap(Bitmap bitmap, Double taxonomyRollupCutoff, Boolean commonAncestorMode) {
        mTopLeafCombinedScore = null;
        if (mTFlite == null) {
            Timber.tag(TAG).e("Image classifier has not been initialized; Skipped.");
            return null;
        }
        if (bitmap == null) {
            Timber.tag(TAG).e("Null input bitmap");
            return null;
        }

        // Get raw vision scores
        float[] visionScores;
        try {
            convertBitmapToByteBuffer(bitmap);
            // Sized by the model, which may not belong to the taxonomy
            float[][] output = new float[1][mTFlite.getOutputTensor(0).numElements()];
            mTFlite.run(imgData, output);
            visionScores = output[0];
        } catch (Exception | OutOfMemoryError exc) {
            Timber.tag(TAG).w("Vision model failed - " + exc);
            return null;
        }
        // In the same order and with the same messages as on iOS
        if (!mTaxonomy.hasScoreForEveryLeaf(visionScores)) {
            throw new RuntimeException("The vision model does not have a score for every taxon of the taxonomy");
        }

        float[] geoScores = null;
        float[] combinedScores = visionScores;
        if (mGeomodelScores != null) {
            geoScores = mGeomodelScores[0];
            combinedScores = combineVisionScores(visionScores, geoScores);
        }
        List<Prediction> predictions = mTaxonomy.predict(combinedScores, visionScores, geoScores, taxonomyRollupCutoff, commonAncestorMode);
        // The taxonomy already finds the top combined score to derive its cutoff
        mTopLeafCombinedScore = mTaxonomy.getTopCombinedScore();
        return predictions;
    }

    /** Closes tflite to release resources. Safe to call more than once. */
    public void close() {
        if (mTFlite != null) {
            mTFlite.close();
            mTFlite = null;
        }
    }

    /** Memory-maps the model file. The mapping stays valid after the file is closed. */
    private MappedByteBuffer loadModelFile() throws IOException {
        try (FileInputStream inputStream = new FileInputStream(mModelFilename);
             FileChannel fileChannel = inputStream.getChannel()) {
            return fileChannel.map(FileChannel.MapMode.READ_ONLY, 0, fileChannel.size());
        }
    }

    /**
     * Writes the RGB values (0-255) of the bitmap's top-left
     * {@code DIM_IMG_SIZE_X x DIM_IMG_SIZE_Y} pixels into {@code imgData} as floats,
     * row by row, i.e. in the model's NHWC layout.
     */
    private void convertBitmapToByteBuffer(Bitmap bitmap) {
        // getPixels fills intValues row by row: pixel (x, y) is at y * DIM_IMG_SIZE_X + x.
        // Row-major order keeps the image upright; column-major order transposed it,
        // which the iOS Vision/CoreML path never did.
        bitmap.getPixels(intValues, 0, DIM_IMG_SIZE_X, 0, 0, DIM_IMG_SIZE_X, DIM_IMG_SIZE_Y);
        int i = 0;
        for (int pixel : intValues) {
            floatValues[i++] = Color.red(pixel);
            floatValues[i++] = Color.green(pixel);
            floatValues[i++] = Color.blue(pixel);
        }
        // The float view uses imgData's native byte order
        imgData.rewind();
        imgData.asFloatBuffer().put(floatValues);
    }

    /**
     * Combines vision and geo model scores
     *
     * @throws RuntimeException if they cannot be combined, e.g. because the models have a different
     *     number of taxa
     */
    private static float[] combineVisionScores(float[] visionScores, float[] geoScores) {
        // The same messages as on iOS
        String message = "Could not combine the vision and geomodel scores: ";
        if (visionScores.length != geoScores.length) {
            throw new RuntimeException(message + "Arrays must have the same shape");
        }

        float[] combinedScores = new float[visionScores.length];
        float sum = 0.0f;

        // First multiply the scores
        for (int i = 0; i < visionScores.length; i++) {
            float visionScore = visionScores[i];
            float geoScore = geoScores[i];
            combinedScores[i] = visionScore * geoScore;
            sum += combinedScores[i];
        }

        // Then normalize so they sum to 1.0
        if (sum == 0) {
            throw new RuntimeException(message + "Sum of elements is zero, normalization not possible.");
        }
        for (int i = 0; i < combinedScores.length; i++) {
            combinedScores[i] = combinedScores[i] / sum;
        }

        return combinedScores;
    }

}

