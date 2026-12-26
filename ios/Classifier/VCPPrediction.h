//
//  VCPPrediction.h
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 3/13/19.
//  Copyright © 2023 iNaturalist. All rights reserved.
//

@import Foundation;

@class VCPNode;

@interface VCPPrediction : NSObject

@property VCPNode* node;
@property double score;
@property double visionScore;
/// Nil when no geomodel was used.
@property(nullable) NSNumber* geoScore;
/// For an ancestor the lowest threshold of the leaves that were left in this
/// prediction, not one of the node. Nil when there is none.
@property(nullable) NSNumber* geoThreshold;
@property NSArray* ancestorIds;

- (instancetype)initWithNode:(VCPNode*)node
                       score:(double)score
                 visionScore:(double)visionScore
                    geoScore:(nullable NSNumber*)geoScore
                geoThreshold:(nullable NSNumber*)geoThreshold;

- (NSDictionary*)asDict;

@end
