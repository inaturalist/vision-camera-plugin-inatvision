package com.visioncameraplugininatvision;

import java.util.Arrays;

public class MLUtilsTest {
    public static void main(String[] args) {
        maxOfNothingIsNull();
        maxFindsTheLargestValue();
        maxDoesNotModifyItsInput();
        combinedScoresAreNormalized();
        topCombinedScoreCanBelongToAnotherLeafThanTopVisionScore();
        System.out.println("MLUtilsTest ok");
    }

    static void maxOfNothingIsNull() {
        check(MLUtils.max(null) == null, "max of null");
        check(MLUtils.max(new float[0]) == null, "max of empty");
    }

    static void maxFindsTheLargestValue() {
        check(MLUtils.max(new float[] {0.1f, 0.7f, 0.2f}) == 0.7f, "max in the middle");
        check(MLUtils.max(new float[] {0.9f, 0.05f, 0.05f}) == 0.9f, "max first");
        check(MLUtils.max(new float[] {0.05f, 0.05f, 0.9f}) == 0.9f, "max last");
        check(MLUtils.max(new float[] {0f, 0f}) == 0f, "all zero");
        check(MLUtils.max(new float[] {-2f, -1f}) == -1f, "all negative");
    }

    static void maxDoesNotModifyItsInput() {
        float[] scores = {0.3f, 0.1f, 0.6f};
        MLUtils.max(scores);
        check(Arrays.equals(scores, new float[] {0.3f, 0.1f, 0.6f}), "input unchanged");
    }

    static void combinedScoresAreNormalized() {
        float[] combined = MLUtils.combineVisionScores(
            new float[] {0.5f, 0.3f, 0.2f}, new float[] {0.2f, 0.2f, 0.2f});
        // A uniform geo score cancels out in the normalization
        check(near(combined[0], 0.5f), "first combined score");
        check(near(combined[1], 0.3f), "second combined score");
        check(near(combined[2], 0.2f), "third combined score");
        check(near(MLUtils.max(combined), 0.5f), "top combined score");
    }

    static void topCombinedScoreCanBelongToAnotherLeafThanTopVisionScore() {
        float[] vision = {0.6f, 0.4f};
        float[] geo = {0.1f, 0.9f};
        float[] combined = MLUtils.combineVisionScores(vision, geo);
        // 0.06 and 0.36 normalize to 1/7 and 6/7
        check(near(combined[0], 1f / 7f), "unlikely leaf");
        check(near(combined[1], 6f / 7f), "likely leaf");
        check(near(MLUtils.max(combined), 6f / 7f), "top combined score");
        check(MLUtils.max(vision) == 0.6f, "vision scores unchanged");
    }

    static boolean near(float actual, float expected) {
        return Math.abs(actual - expected) < 1e-6f;
    }

    static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
