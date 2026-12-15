//
//  VCPGeomodel.m
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 10/18/24.
//  Copyright © 2024 iNaturalist. All rights reserved.
//

#import "VCPGeomodel.h"
#import "VCPMLUtils.h"

@interface VCPGeomodel ()

@property (nonatomic, strong) MLMultiArray *cachedGeoResult;
@property (nonatomic) float cachedLatitude;
@property (nonatomic) float cachedLongitude;
@property (nonatomic) float cachedElevation;


@end

@implementation VCPGeomodel

- (instancetype _Nullable)initWithModelPath:(NSString *)modelPath error:(NSError **)error {
    if (self = [super init]) {
        if (modelPath.length == 0) {
            if (error) *error = VCPMakeError(100, VCPFailedToLoadDescription(@"geomodel", modelPath, nil));
            return nil;
        }

        NSURL *geomodelUrl = [NSURL fileURLWithPath:modelPath];
        NSError *loadError = nil;
        self.geomodel = [MLModel modelWithContentsOfURL:geomodelUrl error:&loadError];
        if (!self.geomodel || loadError) {
            if (error) {
                *error = VCPMakeErrorUnderlying(100,
                                                VCPFailedToLoadDescription(@"geomodel", modelPath, loadError),
                                                loadError);
            }
            return nil;
        }

        // default location change threshold
        self.locationChangeThreshold = 0.001;

    }

    return self;
}

/*
 * iNat geomodel input normalization documented here:
 * https://github.com/inaturalist/inatGeoModelTraining/tree/main#input-normalization
 */
- (NSArray *)normAndEncodeLat:(float)latitude lng:(float)longitude elevation:(float)elevation {
    float normLat = latitude / 90.0;
    float normLng = longitude / 180.0;
    float normElev = 0.0;
    if (elevation > 0) {
        normElev = elevation / 5705.63;
    } else {
        normElev = elevation / 32768.0;
    }
    float a = sin(M_PI * normLng);
    float b = sin(M_PI * normLat);
    float c = cos(M_PI * normLng);
    float d = cos(M_PI * normLat);

    return @[ @(a), @(b), @(c), @(d), @(normElev) ];
}

- (MLMultiArray * _Nullable)predictionsForLat:(float)latitude
                                           lng:(float)longitude
                                     elevation:(float)elevation
                                         error:(NSError **)error {
    if (!self.cachedGeoResult ||
        fabs(latitude - self.cachedLatitude) > self.locationChangeThreshold ||
        fabs(longitude - self.cachedLongitude) > self.locationChangeThreshold ||
        fabs(elevation - self.cachedElevation) > self.locationChangeThreshold)
    {
        MLMultiArray *geoResult = [self geomodelPredictionsForLat:latitude
                                                              lng:longitude
                                                        elevation:elevation
                                                            error:error];
        if (!geoResult) {
            return nil;
        }
        self.cachedGeoResult = geoResult;
        self.cachedLatitude = latitude;
        self.cachedLongitude = longitude;
        self.cachedElevation = elevation;
    }

    return self.cachedGeoResult;
}

- (MLMultiArray * _Nullable)geomodelPredictionsForLat:(float)latitude
                                                  lng:(float)longitude
                                            elevation:(float)elevation
                                                error:(NSError **)error {
    NSArray *geomodelInputs = [self normAndEncodeLat:latitude
                                                 lng:longitude
                                           elevation:elevation];

    MLMultiArray *mlInputs = [[MLMultiArray alloc] initWithShape:@[@1, @5]
                                                        dataType:MLMultiArrayDataTypeDouble
                                                           error:error];
    if (!mlInputs) {
        return nil;
    }
    for (int i = 0; i < 5; i++) {
        mlInputs[i] = geomodelInputs[i];
    }
    MLFeatureValue *fv = [MLFeatureValue featureValueWithMultiArray:mlInputs];

    NSDictionary *fpDict = @{ @"input_1": fv };
    MLDictionaryFeatureProvider *fp = [[MLDictionaryFeatureProvider alloc] initWithDictionary:fpDict
                                                                                        error:error];
    if (!fp) {
        return nil;
    }

    id <MLFeatureProvider> results = [self.geomodel predictionFromFeatures:fp error:error];
    if (!results) {
        return nil;
    }
    MLMultiArray *geomodelScores = [results featureValueForName:@"Identity"].multiArrayValue;
    if (!geomodelScores) {
        if (error) *error = VCPMakeError(10, @"Geomodel output has no multi-array feature named \"Identity\"");
        return nil;
    }

    return geomodelScores;
}

@end
