package com.margelo.nitro.visioncameraplugininatvision.extensions

import com.margelo.nitro.visioncameraplugininatvision.NativeTaxonPrediction
import com.visioncameraplugininatvision.Prediction
import com.visioncameraplugininatvision.Taxonomy

/**
 * Null for a prediction whose taxon or leaf id is not a number.
 */
fun Prediction.toNativeTaxonPrediction(): NativeTaxonPrediction? {
  val map = Taxonomy.nodeToMap(this) ?: return null
  return NativeTaxonPrediction(
    taxon_id = (map["taxon_id"] as Int).toDouble(),
    name = map["name"] as String,
    rank_level = map["rank_level"] as Double,
    score = map["score"] as Double,
    vision_score = map["vision_score"] as Double,
    geo_score = map["geo_score"] as Double?,
    geo_threshold = map["geo_threshold"] as Double?,
    leaf_id = (map["leaf_id"] as Int?)?.toDouble(),
    ancestor_ids = (map["ancestor_ids"] as List<*>).map { (it as Int).toDouble() }.toDoubleArray(),
    rank = map["rank"] as String?,
  )
}
