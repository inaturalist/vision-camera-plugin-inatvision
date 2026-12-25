package com.visioncameraplugininatvision;

import java.io.BufferedReader;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import timber.log.Timber;

/** Taxonomy data structure */
public class Taxonomy {
    private static final String TAG = "Taxonomy";


    List<Node> mNodes;
    Map<String, Node> mNodeByKey;
    List<Node> mLeaves; // this is a convenience array for testing
    Node mLifeNode;

    private Integer mFilterByTaxonId = null; // If null -> no filter by taxon ID defined
    private boolean mNegativeFilter = false;

    private float mTaxonomyRollupCutoff = 0.0f;
    private float mTopCombinedScore = 0.0f;

    /** The highest combined score of any leaf in the last call to {@link #predict}. */
    public float getTopCombinedScore() {
        return mTopCombinedScore;
    }

    public void setFilterByTaxonId(Integer taxonId) {
        if (mFilterByTaxonId != taxonId) {
            Timber.tag(TAG).d("setFilterByTaxonId: changing taxonID filter from " + mFilterByTaxonId + " to " + taxonId);
        }
        mFilterByTaxonId = taxonId;
    }

    public Integer getFilterByTaxonId() {
        return mFilterByTaxonId;
    }

    public void setNegativeFilter(boolean negative) {
        if (mNegativeFilter != negative) {
            Timber.tag(TAG).d("setNegativeFilter: changing negative filter from " + mNegativeFilter + " to " + negative);
        }
        mNegativeFilter = negative;
    }

    public boolean getNegativeFilter() {
        return mNegativeFilter;
    }

    /**
     * Reads the taxonomy CSV file at {@code path}.
     *
     * @throws TaxonomyException if the file cannot be read, is malformed or has no leaf taxa
     */
    public static Taxonomy fromFile(String path) throws TaxonomyException {
        Taxonomy taxonomy;
        try (FileInputStream stream = new FileInputStream(path)) {
            taxonomy = new Taxonomy(stream);
        } catch (IOException | RuntimeException e) {
            throw new TaxonomyException("Failed to read the taxonomy at " + path, e);
        }
        if (taxonomy.getModelSize() == 0) {
            throw new TaxonomyException("No leaf taxa in the taxonomy at " + path, null);
        }
        return taxonomy;
    }

    Taxonomy(InputStream is) {
        // Read the taxonomy CSV file into a list of nodes
        BufferedReader reader = new BufferedReader(new InputStreamReader(is));
        try {
            String headerLine = reader.readLine();
            // Transform header line to array
            String[] headers = headerLine.split(",");


            mNodes = new ArrayList<>();
            mLeaves = new ArrayList<>();
            for (String line; (line = reader.readLine()) != null; ) {
                Node node = new Node(headers, line);
                mNodes.add(node);
                if ((node.leafId != null) && (node.leafId.length() > 0)) {
                    mLeaves.add(node);
                }
            }
        } catch (IOException e) {
            e.printStackTrace();
        }

        // Convert list of nodes into a structure with parents and children
        mNodeByKey = new HashMap<>();

        mLifeNode = createLifeNode();

        for (Node node: mNodes) {
            if (mNodeByKey.put(node.key, node) != null) {
                throw new IllegalArgumentException("More than one taxon " + node.key);
            }
        }
        if (mNodeByKey.put(mLifeNode.key, mLifeNode) != null) {
            throw new IllegalArgumentException("Taxon " + mLifeNode.key + " is Life, which the file must not have");
        }

        List<Node> lifeList = new ArrayList<Node>();
        lifeList.add(mLifeNode);

        for (Node node: mNodes) {
            if ((node.parentKey != null) && (node.parentKey.length() > 0)) {
                Node parent = mNodeByKey.get(node.parentKey);
                if (parent == null) {
                    throw new IllegalArgumentException("No parent of taxon " + node.key);
                }
                parent.addChild(node);
            } else {
                mLifeNode.addChild(node);
            }
        }

        requireValidTree();
    }

    /**
     * Predicting relies on this: the leaf ids are the indexes of the scores, every score belongs to
     * one taxon without children, and every taxon is below Life. The same is checked on iOS.
     */
    private void requireValidTree() {
        boolean[] isLeafIdUsed = new boolean[mLeaves.size()];
        for (Node leaf : mLeaves) {
            int leafId = Integer.parseInt(leaf.leafId);
            if (leafId >= isLeafIdUsed.length || isLeafIdUsed[leafId]) {
                throw new IllegalArgumentException("The leaf ids are not 0 to " + (isLeafIdUsed.length - 1));
            }
            isLeafIdUsed[leafId] = true;
        }
        for (Node node : mNodes) {
            boolean isLeaf = node.leafId != null && node.leafId.length() > 0;
            if (isLeaf != node.children.isEmpty()) {
                throw new IllegalArgumentException("Taxon " + node.key + " has to have either children or a leaf id");
            }
        }
        // Taxa that are their own ancestors are not below Life
        int numBelowLife = 0;
        Deque<Node> remaining = new ArrayDeque<>(mLifeNode.children);
        while (!remaining.isEmpty()) {
            numBelowLife++;
            remaining.addAll(remaining.peek().children);
            remaining.remove();
        }
        if (numBelowLife != mNodes.size()) {
            throw new IllegalArgumentException("Not every taxon is below Life");
        }
    }

    private Node createLifeNode() {
        Node node = new Node();
        node.key = "48460";
        node.rank = 100;
        node.name = "Life";
        node.parent = null;
        return node;
    }

    public int getModelSize() {
        return mLeaves.size();
    }

    /**
     * Checks that a model belongs to the taxonomy: it has one score for every leaf taxon.
     *
     * @throws RuntimeException with the same message as on iOS if it does not
     */
    public void requireScoresOf(String model, float[] scores) {
        if (scores.length < getModelSize()) {
            throw new RuntimeException("The " + model + " does not have a score for every taxon of the taxonomy");
        }
        if (scores.length > getModelSize()) {
            throw new RuntimeException("The taxonomy does not have a taxon for every score of the " + model);
        }
    }

    public List<Prediction> predict(float[] combinedScores, float[] visionScores, float[] geoScores, Boolean commonAncestorMode) {
        // Make a copy of results
        float[] cSCopy = combinedScores.clone();
        // Make sure results is sorted by score
        Arrays.sort(cSCopy);
        // Get result with the highest score
        float topCombinedScore = cSCopy[cSCopy.length - 1];
        mTopCombinedScore = topCombinedScore;
        float scoreRatioCutoff = 0.001f;
        mTaxonomyRollupCutoff = topCombinedScore * scoreRatioCutoff;
        cSCopy = null;

        TaxonScores scores = aggregateAndNormalizeScores(combinedScores, visionScores, geoScores);
        if (commonAncestorMode) {
          List<Prediction> predictions = new ArrayList<>();
          for (String key : scores.combined.keySet()) {
            float combinedScore = scores.combined.get(key);
            float visionScore = scores.vision.get(key);
            Float geoScore = scores.geo.get(key);
            Double geoThreshold = scores.geoThresholds.get(key);
            Node node = mNodeByKey.get(key);
            Prediction prediction = new Prediction(node, combinedScore, visionScore, geoScore, geoThreshold);
            predictions.add(prediction);
          }
          return predictions;
        } else {
          List<Prediction> bestBranch = buildBestBranchFromScores(scores);
          return bestBranch;
        }
    }

    public List<Prediction> expectedNearbyFromClassification(float[][] results) {
        List<Prediction> scores = new ArrayList<>();
        List<Prediction> filteredOutScores = new ArrayList<>();

        for (Node leaf : mLeaves) {
            // We did not implement batch processing here, so we only have one result
            float geoScore = results[0][Integer.valueOf(leaf.leafId)];
            Prediction prediction = new Prediction(leaf, 0, 0, geoScore, leaf.geoThreshold);

            // If geoScore is higher than geoThreshold it means the taxon is "expected nearby"
            if (leaf.geoThreshold != null) {
                // Compared as 32 bit floats, as on iOS. The float closest to the threshold can be below it.
                if (geoScore >= leaf.geoThreshold.floatValue()) {
                    scores.add(prediction);
                } else {
                    filteredOutScores.add(prediction);
                }
            } else {
                scores.add(prediction);
            }
        }

        // Log length of scores
        Timber.tag(TAG).d("Length of scores: " + scores.size());
        Timber.tag(TAG).d("Length of filteredOutScores: " + filteredOutScores.size());

        return scores;
    }

    /**
     * The scores of the taxa that are left after the filter and the cutoff, by taxon id. There are
     * no geo scores without a geomodel, and the geo threshold is null when neither the taxon nor a
     * leaf below it that is left has one.
     */
    private static final class TaxonScores {
        final Map<String, Float> combined = new HashMap<>();
        final Map<String, Float> vision = new HashMap<>();
        final Map<String, Float> geo = new HashMap<>();
        final Map<String, Double> geoThresholds = new HashMap<>();
    }

    /** Aggregates scores for nodes, including non-leaf nodes (so each non-leaf node has a score of the sum of all its dependents) */
    private TaxonScores aggregateAndNormalizeScores(float[] combinedScores, float[] visionScores, float[] geoScores) {
        TaxonScores scores = aggregateScores(combinedScores, visionScores, geoScores, mLifeNode);
        // Re-normalize with the sum of all remaining leaf scores, which is the score of Life.
        // Not with 1 - the sum of the excluded ones: the scores add up to 1 only roughly, and
        // when little is left the rounding error is as large as the result.
        // Without Life, all remaining scores are 0.
        if (scores.combined.containsKey(mLifeNode.key)) {
          float remainingCombinedScore = scores.combined.get(mLifeNode.key);
          float remainingVisionScore = scores.vision.get(mLifeNode.key);
          scores.combined.replaceAll((key, score) -> score / remainingCombinedScore);
          scores.vision.replaceAll((key, score) -> score / remainingVisionScore);
        }
        return scores;
    }

    /** Following: https://github.com/inaturalist/inatVisionAPI/blob/multiclass/inferrers/multi_class_inferrer.py#L136 */
    private TaxonScores aggregateScores(float[] combinedScores, float[] visionScores, float[] geoScores, Node currentNode) {
        // we'll populate this and return it
        TaxonScores scores = new TaxonScores();
        boolean hasGeoScores = geoScores != null;

        if (currentNode.children.size() > 0) {
            float thisScore = 0.0f;
            float thisVisionScore = 0.0f;
            float thisGeoScore = 0.0f;
            double thisGeoThreshold = Double.POSITIVE_INFINITY;
            for (Node child : currentNode.children) {
                TaxonScores childScores = aggregateScores(combinedScores, visionScores, geoScores, child);
                if (childScores.combined.containsKey(child.key)) {
                  float childCombinedScore = childScores.combined.get(child.key);
                  if (childCombinedScore >= mTaxonomyRollupCutoff) {
                    scores.combined.putAll(childScores.combined);
                    thisScore += childCombinedScore;
                    scores.vision.putAll(childScores.vision);
                    thisVisionScore += childScores.vision.get(child.key);
                    if (hasGeoScores) {
                      // Aggregated geo score is the max of descendant geo scores
                      scores.geo.putAll(childScores.geo);
                      thisGeoScore = Math.max(thisGeoScore, childScores.geo.get(child.key));
                    }
                    // Aggregated geo_threshold is the min of descendant geo_thresholds
                    scores.geoThresholds.putAll(childScores.geoThresholds);
                    Double childGeoThreshold = childScores.geoThresholds.get(child.key);
                    if (childGeoThreshold != null) {
                      thisGeoThreshold = Math.min(thisGeoThreshold, childGeoThreshold);
                    }
                  }
                }
            }
            if (thisScore != 0.0f) {
              scores.combined.put(currentNode.key, thisScore);
              scores.vision.put(currentNode.key, thisVisionScore);
              if (hasGeoScores) {
                scores.geo.put(currentNode.key, thisGeoScore);
              } else {
                scores.geo.put(currentNode.key, null);
              }
              if (thisGeoThreshold != Double.POSITIVE_INFINITY) {
                scores.geoThresholds.put(currentNode.key, thisGeoThreshold);
              } else {
                scores.geoThresholds.put(currentNode.key, null);
              }
            }
        } else {
            // base case, no children
            boolean filterOut = false;

            if (mFilterByTaxonId != null) {
                // Filter

                // Reset current prediction score if:
                // A) Negative filter + prediction does contain taxon ID as ancestor
                // B) Non-negative filter + prediction does not contain taxon ID as ancestor
                boolean containsAncestor = hasAncestor(currentNode, mFilterByTaxonId.toString());
                filterOut = (containsAncestor && mNegativeFilter) || (!containsAncestor && !mNegativeFilter);
            }

            float combinedScore = combinedScores[Integer.valueOf(currentNode.leafId)];
            float visionScore = visionScores[Integer.valueOf(currentNode.leafId)];
            if (!filterOut && combinedScore >= mTaxonomyRollupCutoff) {
              scores.combined.put(currentNode.key, combinedScore);
              scores.vision.put(currentNode.key, visionScore);
              if (hasGeoScores) {
                float geoScore = geoScores[Integer.parseInt(currentNode.leafId)];
                scores.geo.put(currentNode.key, geoScore);
              } else {
                scores.geo.put(currentNode.key, null);
              }
              scores.geoThresholds.put(currentNode.key, currentNode.geoThreshold);
            }
        }

        return scores;
    }

    /** Returns whether or not this taxon node has an ancestor with a specified taxon ID */
    private boolean hasAncestor(Node node, String taxonId) {
        if (node.key.equals(taxonId)) {
            return true;
        } else if (node.parent != null) {
            // Climb up the tree
            return hasAncestor(node.parent, taxonId);
        } else {
            // Reach to life node (root node) without finding that taxon ID
            return false;
        }
    }


    /** Finds the best branch from all result scores. Empty when no leaf is left to predict. */
    private List<Prediction> buildBestBranchFromScores(TaxonScores scores) {
        List<Prediction> bestBranch = new ArrayList<>();

        Timber.tag(TAG).d("Number of nodes in combinedScores: " + scores.combined.size());

        // Start from life
        Node currentNode = mLifeNode;

        // Every leaf is filtered out or below the cutoff
        if (!scores.combined.containsKey(currentNode.key)) {
            return bestBranch;
        }

        float lifeCombinedScore = scores.combined.get(currentNode.key);
        float lifeVisionScore = scores.vision.get(currentNode.key);
        Float lifeGeoScore = scores.geo.get(currentNode.key);
        Double lifeGeoThreshold = scores.geoThresholds.get(currentNode.key);
        Prediction lifePrediction = new Prediction(currentNode, lifeCombinedScore, lifeVisionScore, lifeGeoScore, lifeGeoThreshold);
        bestBranch.add(lifePrediction);

        List<Node> currentNodeChildren = currentNode.children;

        // loop while the last current node (the previous best child node) has more children
        while (currentNodeChildren.size() > 0) {
            // find the best child of the current node
            Node bestChild = null;
            float bestChildScore = -1;
            for (Node child : currentNodeChildren) {
              if (scores.combined.containsKey(child.key)) {
                float childScore = scores.combined.get(child.key);
                if (childScore > bestChildScore) {
                  bestChildScore = childScore;
                  bestChild = child;
                }
              }
            }

            if (bestChild == null) {
                break;
            }
            float bestChildVisionScore = scores.vision.get(bestChild.key);
            Float bestChildGeoScore = scores.geo.get(bestChild.key);
            Double bestChildGeoThreshold = scores.geoThresholds.get(bestChild.key);
            Prediction bestChildPrediction = new Prediction(bestChild, bestChildScore, bestChildVisionScore, bestChildGeoScore, bestChildGeoThreshold);
            bestBranch.add(bestChildPrediction);

            currentNode = bestChild;
            currentNodeChildren = currentNode.children;
        }

        return bestBranch;
    }

    /** Converts a prediction result to a map */
    public static Map nodeToMap(Prediction prediction) {
        Map result = new HashMap();

        if (prediction.node == null) return null;

        try {
            result.put("taxon_id", Integer.valueOf(prediction.node.key));
            result.put("name", prediction.node.name);
            result.put("score", prediction.score);
            result.put("vision_score", prediction.visionScore);
            result.put("geo_score", prediction.geoScore);
            if (prediction.geoThreshold != null) {
              result.put("geo_threshold", prediction.geoThreshold);
            }
            result.put("rank_level", (double) prediction.node.rank);
            if ((prediction.node.leafId != null) && (prediction.node.leafId.length() > 0)) {
              result.put("leaf_id", Integer.valueOf(prediction.node.leafId));
            }
        } catch (NumberFormatException exc) {
            // Invalid node key or class ID
            exc.printStackTrace();
            return null;
        }

        // Create the ancestors list for the result
        List<Integer> ancestorsList = new ArrayList<>();
        Node currentNode = prediction.node;
        while (currentNode.parent != null) {
            if ((currentNode.parent.key != null) && (currentNode.parent.key.matches("\\d+"))) {
                ancestorsList.add(Integer.valueOf(currentNode.parent.key));
            }
            currentNode = currentNode.parent;
        }
        Collections.reverse(ancestorsList);
        ArrayList ancestors = new ArrayList();
        for (Integer id : ancestorsList) {
            ancestors.add(id);
        }

        result.put("ancestor_ids", ancestors);

        return result;
    }
}

