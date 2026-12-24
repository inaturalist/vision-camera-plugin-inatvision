import Foundation

extension NativeResult {
  /// From the dictionary a `VCPInatVisionModel` returns.
  init(dictionary: [AnyHashable: Any]) {
    let predictions = dictionary["predictions"] as? [[AnyHashable: Any]] ?? []
    self.init(
      predictions: predictions.compactMap { NativeTaxonPrediction(dictionary: $0) },
      topLeafCombinedScore: (dictionary["topLeafCombinedScore"] as? NSNumber)?.doubleValue,
      bestBranchLeafScore: (dictionary["bestBranchLeafScore"] as? NSNumber)?.doubleValue,
      timeElapsed: (dictionary["timeElapsed"] as? NSNumber)?.doubleValue ?? 0
    )
  }
}

extension NativeTaxonPrediction {
  /// From the dictionary of a `VCPPrediction`. Nil for one without a taxon.
  init?(dictionary: [AnyHashable: Any]) {
    func number(_ key: String) -> Double? {
      return (dictionary[key] as? NSNumber)?.doubleValue
    }
    guard let taxonId = number("taxon_id"), let rankLevel = number("rank_level") else {
      return nil
    }
    let ancestorIds = dictionary["ancestor_ids"] as? [NSNumber] ?? []
    self.init(
      taxon_id: taxonId,
      name: dictionary["name"] as? String ?? "",
      rank_level: rankLevel,
      score: number("score") ?? 0,
      vision_score: number("vision_score") ?? 0,
      geo_score: number("geo_score"),
      geo_threshold: number("geo_threshold"),
      leaf_id: number("leaf_id"),
      ancestor_ids: ancestorIds.map { $0.doubleValue }
    )
  }
}
