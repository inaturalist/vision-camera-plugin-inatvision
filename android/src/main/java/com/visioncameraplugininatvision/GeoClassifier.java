package com.visioncameraplugininatvision;

import static java.lang.Math.PI;
import static java.lang.Math.cos;
import static java.lang.Math.sin;

import android.util.Log;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.util.List;

import timber.log.Timber;

/** Classifies locations (latitude, longitude, elevation) with Tensorflow Lite. */
public class GeoClassifier {

    /** Tag for the {@link Log}. */
    private static final String TAG = "GeoClassifier";

    private final Taxonomy mTaxonomy;
    private final String mModelFilename;
    private final String mTaxonomyFilename;

    /** An instance of the driver class to run model inference with Tensorflow Lite. */
    private Interpreter mTFlite;

    /** Instance variables to cache the geomodel results */
    private final float mLocationChangeThreshold = 0.001f;
    private float[][] mCachedGeoResult;
    private double mCachedLatitude;
    private double mCachedLongitude;
    private double mCachedElevation;

    /** Initializes a {@code GeoClassifier}. */
    public GeoClassifier(String modelPath, String taxonomyPath) throws IOException {
        mModelFilename = modelPath;
        mTaxonomyFilename = taxonomyPath;
        // Read the taxonomy first, so a failure here leaves no interpreter to close
        mTaxonomy = Taxonomy.fromFile(mTaxonomyFilename);

        mTFlite = new Interpreter(loadModelFile());
        Timber.tag(TAG).d("Created a Tensorflow Lite Geomodel Classifier.");
    }

    /*
    * iNat geomodel input normalization documented here:
    * https://github.com/inaturalist/inatGeoModelTraining/tree/main#input-normalization
    */
    public float[] normAndEncodeLocation(double latitude, double longitude, double elevation) {
        double normLat = latitude / 90.0;
        double normLng = longitude / 180.0;
        double normElev;
        if (elevation > 0) {
            normElev = elevation / 5705.63;
        } else {
            normElev = elevation / 32768.0;
        }
        double a = sin(PI * normLng);
        double b = sin(PI * normLat);
        double c = cos(PI * normLng);
        double d = cos(PI * normLat);
        return new float[] { (float) a, (float) b, (float) c, (float) d, (float) normElev };
    }

    /**
     * The score of every taxon at the location.
     *
     * @throws RuntimeException if the model fails, e.g. because the file is another kind of model
     */
    public float[][] predictionsForLocation(double latitude, double longitude, double elevation) {
        if (mCachedGeoResult == null ||
            Math.abs(latitude - mCachedLatitude) > mLocationChangeThreshold ||
            Math.abs(longitude - mCachedLongitude) > mLocationChangeThreshold ||
            Math.abs(elevation - mCachedElevation) > mLocationChangeThreshold)
        {
            float[][] results = classify(latitude, longitude, elevation);
            mCachedGeoResult = results;
            mCachedLatitude = latitude;
            mCachedLongitude = longitude;
            mCachedElevation = elevation;
            return results;
        }

        return mCachedGeoResult;
    }

    public List<Prediction> expectedNearby(double latitude, double longitude, double elevation) {
        float[][] scores = predictionsForLocation(latitude, longitude, elevation);
        if (!mTaxonomy.hasScoreForEveryLeaf(scores[0])) {
            throw new RuntimeException("The geomodel does not have a score for every taxon of the taxonomy");
        }
        return mTaxonomy.expectedNearbyFromClassification(scores);
    }

    private float[][] classify(double latitude, double longitude, double elevation) {
        if (mTFlite == null) {
            Timber.tag(TAG).e("Geomodel classifier has not been initialized; Skipped.");
            throw new RuntimeException("Could not predict with the geomodel");
        }

        // Get normalized inputs
        float[] normalizedInputs = normAndEncodeLocation(latitude, longitude, elevation);

        // Create input array with shape [1][5]
        float[][] inputArray = new float[1][5];
        inputArray[0] = normalizedInputs;

        // Run inference
        try {
            // Tensorflow Lite would resize the input of another kind of model to fit, and then
            // crash in native code
            int inputSize = mTFlite.getInputTensor(0).numElements();
            if (inputSize != normalizedInputs.length) {
                throw new IllegalArgumentException("The model takes " + inputSize + " inputs");
            }
            // Sized by the model, which may not belong to the taxonomy
            float[][] outputArray = new float[1][mTFlite.getOutputTensor(0).numElements()];
            mTFlite.run(inputArray, outputArray);
            return outputArray;
        } catch (Exception | OutOfMemoryError exc) {
            Timber.tag(TAG).w("Geomodel failed - " + exc);
            throw new RuntimeException("Could not predict with the geomodel");
        }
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
}

