package com.visioncameraplugininatvision;

/** Score math shared by the classifiers. Plain Java, so it can be tested off-device. */
public class MLUtils {

    /** Combines vision and geo model scores */
    public static float[] combineVisionScores(float[] visionScores, float[] geoScores) {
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
        if (sum > 0) {
            for (int i = 0; i < combinedScores.length; i++) {
                combinedScores[i] = combinedScores[i] / sum;
            }
        }

        return combinedScores;
    }

    /** Returns the largest value in scores, or null if scores is null or empty. */
    public static Float max(float[] scores) {
        if (scores == null || scores.length == 0) {
            return null;
        }
        float max = scores[0];
        for (float score : scores) {
            max = Math.max(max, score);
        }
        return max;
    }

}
