//
//  VCPModelProvider.h
//  VisionCameraPluginInatVision
//
//  Copyright © 2026 iNaturalist. All rights reserved.
//

#import <Foundation/Foundation.h>

@class VCPTaxonomy;
@class VCPGeomodel;
@class VCPVisionModel;

NS_ASSUME_NONNULL_BEGIN

@interface VCPModelProvider : NSObject

+ (nullable VCPTaxonomy *)taxonomyWithTaxonomyFile:(NSString *)taxonomyPath error:(NSError **)error;
+ (nullable VCPGeomodel *)geomodelWithModelFile:(NSString *)modelPath error:(NSError **)error;
+ (nullable VCPVisionModel *)visionModelWithModelFile:(NSString *)modelPath error:(NSError **)error;

@end

NS_ASSUME_NONNULL_END
