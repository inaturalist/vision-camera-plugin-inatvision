package com.visioncameraplugininatvision;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class Node {
    public String key;

    public String name;

    public String parentKey;

    public float rank;

    public String leafId;

    /** As in the taxonomy file. The threshold of a prediction can be another one. */
    public final Double geoThreshold;

    public transient Node parent;

    public transient List<Node> children = new ArrayList<>();

    public String toString() {
        return String.format("%s: %s (rank = %s; parent = %s)", key, name, rank, parent != null ? parent.key : "N/A");
    }

    // Initialize the node from a CSV line
    // taxonomy_with_thresholds.csv from scripts/createTaxonomy.js:
    // parent_taxon_id,taxon_id,rank_level,leaf_class_id,geo_threshold,name
    // Throws an IllegalArgumentException for a line without a taxon id or a rank level, or with a
    // malformed number. The same lines are malformed on iOS.
    public Node(String[] headers, String line) {
        String[] parts = line.trim().split(",", headers.length);
        if (parts.length < headers.length) {
          throw new IllegalArgumentException("Too few fields: " + line);
        }
        List<String> headerList = new ArrayList<>(Arrays.asList(headers));

        if (headerList.contains("parent_taxon_id")) {
          int parentTaxonIdIndex = headerList.indexOf("parent_taxon_id");
          this.parentKey = parts[parentTaxonIdIndex];
          if (this.parentKey.length() > 0) {
            requireId(this.parentKey);
          }
        }

        if (headerList.contains("taxon_id")) {
          int taxonIdIndex = headerList.indexOf("taxon_id");
          this.key = parts[taxonIdIndex];
        }
        requireId(this.key);

        int rankLevelIndex = headerList.indexOf("rank_level");
        if (rankLevelIndex == -1) {
          throw new IllegalArgumentException("No rank_level");
        }
        this.rank = (float) parseNumber(parts[rankLevelIndex]);

        if (headerList.contains("leaf_class_id")) {
          int leafClassIdIndex = headerList.indexOf("leaf_class_id");
          this.leafId = parts[leafClassIdIndex];
          if (this.leafId.length() > 0) {
            requireId(this.leafId);
          }
        }

        Double geoThreshold = null;
        // Added by scripts/createTaxonomy.js from the geomodel thresholds file.
        // spatial_threshold, when still present, is not a threshold.
        if (headerList.contains("geo_threshold")) {
          int spatialThresholdIndex = headerList.indexOf("geo_threshold");
          String spatialThreshold = parts[spatialThresholdIndex];
          if (spatialThreshold.length() > 0) {
            geoThreshold = parseNumber(spatialThreshold);
          }
        }
        this.geoThreshold = geoThreshold;

        if (headerList.contains("name")) {
          int nameIndex = headerList.indexOf("name");
          this.name = parts[nameIndex];
        }
    }

    public Node() {
        this.geoThreshold = null;
    }

    // Only digits, and not too large for an int
    private static void requireId(String value) {
        if (value == null) {
          throw new IllegalArgumentException("No id");
        }
        for (int i = 0; i < value.length(); i++) {
          if (value.charAt(i) < '0' || value.charAt(i) > '9') {
            throw new IllegalArgumentException("Not an id: " + value);
          }
        }
        Integer.parseInt(value);
    }

    private static double parseNumber(String value) {
        double number = Double.parseDouble(value);
        if (Double.isNaN(number) || Double.isInfinite(number)) {
          throw new IllegalArgumentException("Not a number: " + value);
        }
        return number;
    }

    public void addChild(Node child) {
        children.add(child);
        child.parent = this;
    }

}

