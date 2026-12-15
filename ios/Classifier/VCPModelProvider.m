//
//  VCPModelProvider.m
//  VisionCameraPluginInatVision
//
//  Copyright © 2026 iNaturalist. All rights reserved.
//

#import "VCPModelProvider.h"

#import "VCPTaxonomy.h"
#import "VCPGeomodel.h"
#import "VCPVisionModel.h"

@implementation VCPModelProvider

+ (nullable VCPTaxonomy *)taxonomyWithTaxonomyFile:(NSString *)taxonomyPath error:(NSError **)error {
    if (taxonomyPath.length == 0) {
        return [[VCPTaxonomy alloc] initWithTaxonomyFile:taxonomyPath error:error];
    }

    static NSMutableDictionary<NSString *, VCPTaxonomy *> *cache = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        cache = [NSMutableDictionary dictionary];
    });

    VCPTaxonomy *taxonomy = cache[taxonomyPath];
    if (taxonomy == nil) {
        taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:taxonomyPath error:error];
        if (taxonomy != nil) {
            cache[taxonomyPath] = taxonomy;
        }
    }

    return taxonomy;
}

+ (nullable VCPGeomodel *)geomodelWithModelFile:(NSString *)modelPath error:(NSError **)error {
    if (modelPath.length == 0) {
        return [[VCPGeomodel alloc] initWithModelPath:modelPath error:error];
    }

    static NSMutableDictionary<NSString *, VCPGeomodel *> *cache = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        cache = [NSMutableDictionary dictionary];
    });

    VCPGeomodel *geomodel = cache[modelPath];
    if (geomodel == nil) {
        geomodel = [[VCPGeomodel alloc] initWithModelPath:modelPath error:error];
        if (geomodel != nil) {
            cache[modelPath] = geomodel;
        }
    }

    return geomodel;
}

+ (nullable VCPVisionModel *)visionModelWithModelFile:(NSString *)modelPath error:(NSError **)error {
    if (modelPath.length == 0) {
        return [[VCPVisionModel alloc] initWithModelPath:modelPath error:error];
    }

    static NSMutableDictionary<NSString *, VCPVisionModel *> *cache = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        cache = [NSMutableDictionary dictionary];
    });

    VCPVisionModel *visionModel = cache[modelPath];
    if (visionModel == nil) {
        visionModel = [[VCPVisionModel alloc] initWithModelPath:modelPath error:error];
        if (visionModel != nil) {
            cache[modelPath] = visionModel;
        }
    }

    return visionModel;
}

@end
