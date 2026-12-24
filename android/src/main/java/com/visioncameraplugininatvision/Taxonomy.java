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
    private float mExcludedLeafCombinedScoresSum = 0.0f;
    private float mExcludedLeafVisionScoresSum = 0.0f;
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

    public void setTaxonomyRollupCutoff(float taxonomyRollupCutoff) {
        if (mTaxonomyRollupCutoff != taxonomyRollupCutoff) {
            Timber.tag(TAG).d("setTaxonomyRollupCutoff: changing taxonomyRollupCutoff from " + mTaxonomyRollupCutoff + " to " + taxonomyRollupCutoff);
        }
        mTaxonomyRollupCutoff = taxonomyRollupCutoff;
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

    public List<Prediction> predict(float[] combinedScores, float[] visionScores, float[] geoScores, Double taxonomyRollupCutoff, Boolean commonAncestorMode) {
        // Make a copy of results
        float[] cSCopy = combinedScores.clone();
        // Make sure results is sorted by score
        Arrays.sort(cSCopy);
        // Get result with the highest score
        float topCombinedScore = cSCopy[cSCopy.length - 1];
        mTopCombinedScore = topCombinedScore;
        float scoreRatioCutoff = 0.001f;
        float cutoff = topCombinedScore * scoreRatioCutoff;
        setTaxonomyRollupCutoff(cutoff);
        // If taxonomy rollup is given from outside use it instead
        if (taxonomyRollupCutoff != null) {
          setTaxonomyRollupCutoff(taxonomyRollupCutoff.floatValue());
        }
        cSCopy = null;

        Map<String, Map> aggregatedScores = aggregateAndNormalizeScores(combinedScores, visionScores, geoScores);
        if (commonAncestorMode) {
          Map<String, Float> aggregatedCombinedScores = aggregatedScores.get("aggregatedCombinedScores");
          Map<String, Float> aggregatedVisionScores = aggregatedScores.get("aggregatedVisionScores");
          Map<String, Float> aggregatedGeoScores = aggregatedScores.get("aggregatedGeoScores");
          Map<String, Double> aggregatedGeoThresholds = aggregatedScores.get("aggregatedGeoThresholds");
          List<Prediction> predictions = new ArrayList<>();
          for (String key : aggregatedCombinedScores.keySet()) {
            float combinedScore = aggregatedCombinedScores.get(key);
            float visionScore = aggregatedVisionScores.get(key);
            Float geoScore = aggregatedGeoScores.get(key);
            Double geoThreshold = aggregatedGeoThresholds.get(key);
            Node node = mNodeByKey.get(key);
            node.geoThreshold = geoThreshold;
            Prediction prediction = new Prediction(node, combinedScore, visionScore, geoScore);
            predictions.add(prediction);
          }
          return predictions;
        } else {
          List<Prediction> bestBranch = buildBestBranchFromScores(aggregatedScores);
          return bestBranch;
        }
    }

    public List<Prediction> expectedNearbyFromClassification(float[][] results) {
        List<Prediction> scores = new ArrayList<>();
        List<Prediction> filteredOutScores = new ArrayList<>();

        for (Node leaf : mLeaves) {
            // We did not implement batch processing here, so we only have one result
            float geoScore = results[0][Integer.valueOf(leaf.leafId)];
            Prediction prediction = new Prediction(leaf, 0, 0, geoScore);

            // If geoScore is higher than geoThreshold it means the taxon is "expected nearby"
            if (leaf.geoThreshold != null) {
                Double threshold = leaf.geoThreshold;
                if (geoScore >= threshold) {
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

    /** Aggregates scores for nodes, including non-leaf nodes (so each non-leaf node has a score of the sum of all its dependents) */
    private Map<String, Map> aggregateAndNormalizeScores(float[] combinedScores, float[] visionScores, float[] geoScores) {
        // Reset the sum of removed leaf scores
        mExcludedLeafCombinedScoresSum = 0.0f;
        mExcludedLeafVisionScoresSum = 0.0f;
        Map<String, Map> aggregatedScores = aggregateScores(combinedScores, visionScores, geoScores, mLifeNode);
        Map<String, Float> aggregatedCombinedScores = aggregatedScores.get("aggregatedCombinedScores");
        Map<String, Float> aggregatedVisionScores = aggregatedScores.get("aggregatedVisionScores");
        // Re-normalize combined scores with the sum of all remaining leaf scores
        for (String key : aggregatedCombinedScores.keySet()) {
          aggregatedCombinedScores.put(key, aggregatedCombinedScores.get(key) / (1.0f - mExcludedLeafCombinedScoresSum));
        }
        // Re-normalize vision scores with the sum of all remaining leaf scores
        for (String key : aggregatedVisionScores.keySet()) {
          aggregatedVisionScores.put(key, aggregatedVisionScores.get(key) / (1.0f - mExcludedLeafVisionScoresSum));
        }
        Map<String, Map> scores = new HashMap<>();
        scores.put("aggregatedCombinedScores", aggregatedCombinedScores);
        scores.put("aggregatedVisionScores", aggregatedVisionScores);
        scores.put("aggregatedGeoScores", aggregatedScores.get("aggregatedGeoScores"));
        scores.put("aggregatedGeoThresholds", aggregatedScores.get("aggregatedGeoThresholds"));
        return scores;
    }

    /** Following: https://github.com/inaturalist/inatVisionAPI/blob/multiclass/inferrers/multi_class_inferrer.py#L136 */
    private Map<String, Map> aggregateScores(float[] combinedScores, float[] visionScores, float[] geoScores, Node currentNode) {
        // we'll populate this and return it
        Map<String, Map> aggregatedScores = new HashMap<>();
        Map<String, Float> aggregatedCombinedScores = new HashMap<>();
        Map<String, Float> aggregatedVisionScores = new HashMap<>();
        boolean hasGeoScores = geoScores != null;
        Map<String, Float> aggregatedGeoScores = new HashMap<>();
        Map<String, Double> aggregatedGeoThresholds = new HashMap<>();

        if (currentNode.children.size() > 0) {
            float thisScore = 0.0f;
            float thisVisionScore = 0.0f;
            float thisGeoScore = 0.0f;
            double thisGeoThreshold = Double.POSITIVE_INFINITY;
            for (Node child : currentNode.children) {
                Map<String, Map> childScores = aggregateScores(combinedScores, visionScores, geoScores, child);
                Map<String, Float> aggregatedChildCombinedScores = childScores.get("aggregatedCombinedScores");
                if (aggregatedChildCombinedScores.containsKey(child.key)) {
                  float childCombinedScore = aggregatedChildCombinedScores.get(child.key);
                  if (childCombinedScore >= mTaxonomyRollupCutoff) {
                    aggregatedCombinedScores.putAll(aggregatedChildCombinedScores);
                    thisScore += childCombinedScore;
                    Map<String, Float> aggregatedChildVisionScores = childScores.get("aggregatedVisionScores");
                    aggregatedVisionScores.putAll(aggregatedChildVisionScores);
                    thisVisionScore += aggregatedChildVisionScores.get(child.key);
                    if (hasGeoScores) {
                      // Aggregated geo score is the max of descendant geo scores
                      Map<String, Float> aggregatedChildGeoScores = childScores.get("aggregatedGeoScores");
                      aggregatedGeoScores.putAll(aggregatedChildGeoScores);
                      thisGeoScore = Math.max(thisGeoScore, aggregatedChildGeoScores.get(child.key));
                    }
                    // Aggregated geo_threshold is the min of descendant geo_thresholds
                    Map<String, Double> aggregatedChildGeoThresholds = childScores.get("aggregatedGeoThresholds");
                    aggregatedGeoThresholds.putAll(aggregatedChildGeoThresholds);
                    if (aggregatedChildGeoThresholds.containsKey(child.key)) {
                      if (aggregatedChildGeoThresholds.get(child.key) != null) {
                        thisGeoThreshold = Math.min(thisGeoThreshold, aggregatedChildGeoThresholds.get(child.key));
                      }
                    }
                  }
                }
            }
            if (thisScore != 0.0f) {
              aggregatedCombinedScores.put(currentNode.key, thisScore);
              aggregatedVisionScores.put(currentNode.key, thisVisionScore);
              if (hasGeoScores) {
                aggregatedGeoScores.put(currentNode.key, thisGeoScore);
              } else {
                aggregatedGeoScores.put(currentNode.key, null);
              }
              if (thisGeoThreshold != Double.POSITIVE_INFINITY) {
                aggregatedGeoThresholds.put(currentNode.key, thisGeoThreshold);
              } else {
                aggregatedGeoThresholds.put(currentNode.key, null);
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
              aggregatedCombinedScores.put(currentNode.key, combinedScore);
              aggregatedVisionScores.put(currentNode.key, visionScore);
              if (hasGeoScores) {
                float geoScore = geoScores[Integer.parseInt(currentNode.leafId)];
                aggregatedGeoScores.put(currentNode.key, geoScore);
              } else {
                aggregatedGeoScores.put(currentNode.key, null);
              }
              aggregatedGeoThresholds.put(currentNode.key, currentNode.geoThreshold);
            } else {
              mExcludedLeafCombinedScoresSum += combinedScore;
              mExcludedLeafVisionScoresSum += visionScore;
            }
        }

        // Return a map with the three aggregated scores
        aggregatedScores.put("aggregatedCombinedScores", aggregatedCombinedScores);
        aggregatedScores.put("aggregatedVisionScores", aggregatedVisionScores);
        aggregatedScores.put("aggregatedGeoScores", aggregatedGeoScores);
        aggregatedScores.put("aggregatedGeoThresholds", aggregatedGeoThresholds);
        return aggregatedScores;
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
    private List<Prediction> buildBestBranchFromScores(Map<String, Map> scores) {
        List<Prediction> bestBranch = new ArrayList<>();

        Map<String, Float> combinedScores = scores.get("aggregatedCombinedScores");
        Map<String, Float> visionScores = scores.get("aggregatedVisionScores");
        Map<String, Float> geoScores = scores.get("aggregatedGeoScores");
        Map<String, Double> geoThresholds = scores.get("aggregatedGeoThresholds");
        Timber.tag(TAG).d("Number of nodes in combinedScores: " + combinedScores.size());

        // Start from life
        Node currentNode = mLifeNode;

        // Every leaf is filtered out or below the cutoff
        if (!combinedScores.containsKey(currentNode.key)) {
            return bestBranch;
        }

        float lifeCombinedScore = combinedScores.get(currentNode.key);
        float lifeVisionScore = visionScores.get(currentNode.key);
        Float lifeGeoScore = geoScores.get(currentNode.key);
        currentNode.geoThreshold = geoThresholds.get(currentNode.key);
        Prediction lifePrediction = new Prediction(currentNode, lifeCombinedScore, lifeVisionScore, lifeGeoScore);
        bestBranch.add(lifePrediction);

        List<Node> currentNodeChildren = currentNode.children;

        // loop while the last current node (the previous best child node) has more children
        while (currentNodeChildren.size() > 0) {
            // find the best child of the current node
            Node bestChild = null;
            float bestChildScore = -1;
            for (Node child : currentNodeChildren) {
              if (combinedScores.containsKey(child.key)) {
                float childScore = combinedScores.get(child.key);
                if (childScore > bestChildScore) {
                  bestChildScore = childScore;
                  bestChild = child;
                }
              }
            }

            if (bestChild == null) {
                break;
            }
            float bestChildVisionScore = visionScores.get(bestChild.key);
            Float bestChildGeoScore = geoScores.get(bestChild.key);
            bestChild.geoThreshold = geoThresholds.get(bestChild.key);
            Prediction bestChildPrediction = new Prediction(bestChild, bestChildScore, bestChildVisionScore, bestChildGeoScore);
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
            if ((prediction.node.geoThreshold != null)) {
              result.put("geo_threshold", prediction.node.geoThreshold);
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

