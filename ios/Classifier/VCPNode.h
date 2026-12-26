//
//  VCPNode.h
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 3/13/19.
//  Copyright © 2023 iNaturalist. All rights reserved.
//

@import Foundation;

@interface VCPNode : NSObject

@property NSNumber* taxonId;
@property NSString* name;
@property NSNumber* rank;
@property NSNumber* leafId;
@property NSNumber* parentTaxonId;
/// As in the taxonomy file. The threshold of a prediction can be another one.
@property(readonly) NSNumber* geoThreshold;

@property(weak) VCPNode* parent;
@property NSMutableArray<VCPNode*>* children;

/// Nil for a line without a taxon id or a rank level, or with a malformed number.
- (instancetype)initWithHeaders:(NSArray<NSString*>*)headers line:(NSString*)line;
- (void)addChild:(VCPNode*)child;
/// Without the geo threshold, which belongs to a prediction.
- (NSDictionary*)asDict;

@end
