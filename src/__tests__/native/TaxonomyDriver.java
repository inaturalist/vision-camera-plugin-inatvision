package com.visioncameraplugininatvision;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;

/**
 * Runs Taxonomy on score arrays from a file and prints what the app would
 * hand to JavaScript. src/__tests__/helpers/taxonomyDrivers.js describes the
 * file formats.
 *
 * Usage: TaxonomyDriver taxonomy.csv cases.txt [taxonomy.csv cases.txt ...]
 */
public class TaxonomyDriver {
    public static void main(String[] args) throws Exception {
        StringBuilder out = new StringBuilder();
        for (int arg = 0; arg + 1 < args.length; arg += 2) {
            // One taxonomy for all cases of a file, like one classifier for many frames
            Taxonomy taxonomy;
            try {
                taxonomy = Taxonomy.fromFile(args[arg]);
            } catch (TaxonomyException e) {
                out.append("rejected\n");
                continue;
            }
            out.append("taxonomy\n");

            List<String> lines = Files.readAllLines(Paths.get(args[arg + 1]), StandardCharsets.UTF_8);
            for (int i = 0; i + 3 < lines.size(); i += 4) {
                String[] header = lines.get(i).split(" ");
                String id = header[1];
                String mode = header[2];
                Double cutoff = header[3].equals("-") ? null : Double.valueOf(header[3]);
                boolean negativeFilter = header[4].startsWith("!");
                String filter = negativeFilter ? header[4].substring(1) : header[4];
                taxonomy.setFilterByTaxonId(filter.equals("-") ? null : Integer.valueOf(filter));
                taxonomy.setNegativeFilter(negativeFilter);
                float[] combined = parseFloats(lines.get(i + 1));
                float[] vision = parseFloats(lines.get(i + 2));
                float[] geo = parseFloats(lines.get(i + 3));

                out.append("case\t").append(id).append('\n');
                List<Prediction> predictions;
                if (mode.equals("nearby")) {
                    predictions = taxonomy.expectedNearbyFromClassification(new float[][] {geo});
                } else {
                    predictions = taxonomy.predict(combined, vision, geo, cutoff, mode.equals("ancestor"));
                    out.append("top\t").append(taxonomy.getTopCombinedScore()).append('\n');
                }
                for (Prediction prediction : predictions) {
                    appendPrediction(out, Taxonomy.nodeToMap(prediction));
                }
                out.append("end\n");
            }
        }
        System.out.print(out);
    }

    static float[] parseFloats(String line) {
        if (line.equals("-")) {
            return null;
        }
        String[] parts = line.split(" ");
        float[] values = new float[parts.length];
        for (int i = 0; i < parts.length; i++) {
            values[i] = Float.parseFloat(parts[i]);
        }
        return values;
    }

    // One line per prediction: key=value pairs separated by tabs, the name last
    static void appendPrediction(StringBuilder out, Map map) {
        out.append("prediction");
        for (String key : new String[] {
            "taxon_id", "rank_level", "rank", "leaf_id", "score", "vision_score", "geo_score", "geo_threshold"
        }) {
            if (map.containsKey(key)) {
                out.append('\t').append(key).append('=').append(map.get(key));
            }
        }
        StringBuilder ancestors = new StringBuilder();
        for (Object ancestorId : (List) map.get("ancestor_ids")) {
            if (ancestors.length() > 0) {
                ancestors.append(',');
            }
            ancestors.append(ancestorId);
        }
        out.append("\tancestor_ids=").append(ancestors);
        out.append("\tname=").append(map.get("name")).append('\n');
    }
}
