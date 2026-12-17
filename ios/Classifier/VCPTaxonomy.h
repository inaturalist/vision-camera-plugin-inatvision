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

- (instancetype)initWithTaxonomyFile:(NSString *)taxaFile;
- (NSArray *)expectedNearbyFromClassification:(MLMultiArray *)classification;
// Returns the top combined score the cutoff is derived from
- (float)deriveTopScoreRatioCutoff:(MLMultiArray *)classification;
- (NSArray *)inflateTopBranchFromClassification:(MLMultiArray *)classification visionScores:(MLMultiArray *)visionScores geoScores:(MLMultiArray *)geoScores;
- (NSArray *)inflateCommonAncestorFromClassification:(MLMultiArray *)classification visionScores:(MLMultiArray *)visionScores geoScores:(MLMultiArray *)geoScores;

@end
