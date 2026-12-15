package com.visioncameraplugininatvision;

public class NodeTest {
    // scripts/createTaxonomy.js keeps any leftover spatial_threshold column,
    // appends geo_threshold, and moves name to the end.
    static final String[] SCRIPT_HEADERS = {
        "parent_taxon_id",
        "taxon_id",
        "rank_level",
        "leaf_class_id",
        "spatial_threshold",
        "geo_threshold",
        "name"
    };

    public static void main(String[] args) {
        scriptCsvUsesGeoThreshold();
        spatialThresholdAloneIsIgnored();
        emptyGeoThresholdStaysEmpty();
        commaInNameDoesNotShiftEarlierColumns();
        fractionalRankIsPreserved();
        System.out.println("NodeTest ok");
    }

    static void scriptCsvUsesGeoThreshold() {
        Node root = new Node(SCRIPT_HEADERS, ",1,70,,,,Animalia");
        check(root.parentKey.isEmpty(), "empty parent stays empty");
        check(root.key.equals("1"), "taxon id");
        check(root.rank == 70f, "rank");
        check(root.leafId.isEmpty(), "missing leaf id stays empty");
        check(root.geoThreshold == null, "empty geo_threshold");
        check(root.name.equals("Animalia"), "name");

        Node leaf = new Node(SCRIPT_HEADERS, "4950,4956,10,20,0.8,0.009,Ardea herodias");
        check(leaf.parentKey.equals("4950"), "parent id");
        check(leaf.key.equals("4956"), "leaf taxon id");
        check(leaf.leafId.equals("20"), "leaf id");
        check(leaf.geoThreshold != null && leaf.geoThreshold == 0.009, "geo_threshold");
        check(leaf.name.equals("Ardea herodias"), "leaf name");
    }

    static void spatialThresholdAloneIsIgnored() {
        String[] headers = {
            "parent_taxon_id",
            "taxon_id",
            "rank_level",
            "leaf_class_id",
            "iconic_class_id",
            "spatial_class_id",
            "spatial_threshold",
            "name"
        };
        Node leaf = new Node(headers, "4950,4956,10,20,5,20,0.009,Ardea herodias");
        check(leaf.geoThreshold == null, "spatial_threshold is not geo_threshold");
        check(leaf.name.equals("Ardea herodias"), "name");
        check(leaf.leafId.equals("20"), "leaf id");
    }

    static void emptyGeoThresholdStaysEmpty() {
        Node node = new Node(SCRIPT_HEADERS, "1,2,10,4,0.8,,Plain");
        check(node.geoThreshold == null, "empty geo_threshold");
        check(node.name.equals("Plain"), "name");
    }

    static void commaInNameDoesNotShiftEarlierColumns() {
        Node node = new Node(SCRIPT_HEADERS, "1,2,10,4,0.8,0.25,Crow, Common");
        check(node.geoThreshold != null && node.geoThreshold == 0.25, "threshold before a comma name");
        check(node.name.equals("Crow, Common"), "comma name");
        check(node.rank == 10f, "rank before a comma name");
        check(node.leafId.equals("4"), "leaf id before a comma name");
    }

    static void fractionalRankIsPreserved() {
        String[] headers = {"taxon_id", "rank_level", "geo_threshold", "name"};
        Node node = new Node(headers, "9,34.5,0.1,Parvorder");
        check(node.rank == 34.5f, "rank 34.5");
        check(node.geoThreshold != null && node.geoThreshold == 0.1, "geo_threshold");
        check(node.key.equals("9"), "taxon id");
    }

    static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }
}
