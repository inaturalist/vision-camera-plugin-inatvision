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

/// The number of leaf taxa: a model for this taxonomy has one score for each.
@property(readonly) NSUInteger leafCount;

/// Nil if the file cannot be read, is malformed or has no leaf taxa.
- (nullable instancetype)initWithTaxonomyFile:(NSString*)taxaFile;
- (NSArray*)expectedNearbyFromClassification:(MLMultiArray*)classification;
// Returns the top combined score the cutoff is derived from
- (float)deriveTopScoreRatioCutoff:(MLMultiArray*)classification;
- (NSArray*)inflateTopBranchFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores;
- (NSArray*)inflateCommonAncestorFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores;

@end
