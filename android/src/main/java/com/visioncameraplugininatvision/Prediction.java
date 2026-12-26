package com.visioncameraplugininatvision;

public class Prediction {
    public Node node;
    public Double score;
    public Double visionScore;
    public Double geoScore;
    /**
     * For an ancestor the lowest threshold of the leaves that were left in this prediction, not one of
     * the node. Null when there is none.
     */
    public Double geoThreshold;
    public Float rank;

    public Prediction(Node n, float p, float vS, Float gS, Double gT) {
        node = n;
        score = (double) p;
        visionScore = (double) vS;
        if (gS != null) {
          geoScore = Double.valueOf(gS);
        }
        geoThreshold = gT;
        rank = n.rank;
    }
}

