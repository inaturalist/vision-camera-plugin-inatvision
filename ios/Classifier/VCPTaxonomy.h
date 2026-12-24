//
//  VCPTaxonomy.h
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 3/13/19.
//  Copyright © 2023 iNaturalist. All rights reserved.
//

@import Foundation;
@import CoreML;

@class VCPPrediction;

@interface VCPTaxonomy : NSObject

@property float taxonomyRollupCutoff;

/// Nil if the file cannot be read, is malformed or has no leaf taxa.
- (nullable instancetype)initWithTaxonomyFile:(NSString*)taxaFile;
/// Whether the scores have one for every leaf taxon. Reading one that is missing
/// throws.
- (BOOL)hasScoreForEveryLeaf:(MLMultiArray*)classification;
- (NSArray*)expectedNearbyFromClassification:(MLMultiArray*)classification;
// Returns the top combined score the cutoff is derived from
- (float)deriveTopScoreRatioCutoff:(MLMultiArray*)classification;
- (NSArray*)inflateTopBranchFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores;
- (NSArray*)inflateCommonAncestorFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores;

@end
