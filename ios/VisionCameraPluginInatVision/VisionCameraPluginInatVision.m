#import "VisionCameraPluginInatVisionPlugin.h"

@import UIKit;
@import Vision;
@import CoreML;
@import CoreGraphics;

#import "VCPTaxonomy.h"
#import "VCPPrediction.h"
#import "VCPGeomodel.h"
#import "VCPVisionModel.h"
#import "VCPMLUtils.h"
#import "VCPModelProvider.h"

@implementation VisionCameraPluginInatVisionPlugin

- (nullable NSDictionary *)callback:(CVPixelBufferRef)pixelBuffer
                      withArguments:(NSDictionary *)arguments
                              error:(NSError **)error {
    // Start timestamp
    NSDate *startDate = [NSDate date];

#ifdef DEBUG
    NSLog(@"inatVision arguments: %@", arguments);
#endif
    // Destructure version out of options
    NSString *version = arguments[@"version"];
    // Destructure model path out of options
    NSString *modelPath = arguments[@"modelPath"];
    // Destructure taxonomy path out of options
    NSString *taxonomyPath = arguments[@"taxonomyPath"];
    // Destructure taxonomyRollupCutoff out of options
    NSNumber *taxonomyRollupCutoff = arguments[@"taxonomyRollupCutoff"];
    // Destructure location out of options
    NSDictionary *location = arguments[@"location"];
    // Destructure latitude out of location
    NSNumber *latitude = location[@"latitude"];
    // Destructure longitude out of location
    NSNumber *longitude = location[@"longitude"];
    // Destructure elevation out of location
    NSNumber *elevation = location[@"elevation"];
    // Destructure geomodel path out of options
    NSString *geomodelPath = arguments[@"geomodelPath"];

    MLMultiArray *geomodelPreds = nil;
    if ([arguments objectForKey:@"useGeomodel"] &&
        [[arguments objectForKey:@"useGeomodel"] boolValue])
    {
        VCPGeomodel *geomodel = [VCPModelProvider geomodelWithModelFile:geomodelPath];
        if (!geomodel) {
            if (error) *error = VCPMakeError(100, [NSString stringWithFormat:@"Failed to load geomodel at path: %@", geomodelPath]);
            return nil;
        }
        geomodelPreds = [geomodel predictionsForLat:latitude.floatValue
                                                lng:longitude.floatValue
                                          elevation:elevation.floatValue
                                              error:error];
        if (!geomodelPreds) {
            return nil;
        }
    } else {
#ifdef DEBUG
        NSLog(@"Not using geomodel for this frame.");
#endif
    }

    UIImageOrientation orientation = UIImageOrientationUp;

    VCPVisionModel *cvModel = [VCPModelProvider visionModelWithModelFile:modelPath];
    if (!cvModel) {
        if (error) *error = VCPMakeError(101, [NSString stringWithFormat:@"Failed to load vision model at path: %@", modelPath]);
        return nil;
    }
    MLMultiArray *visionScores = [cvModel visionPredictionsForPixelBuffer:pixelBuffer
                                                              orientation:orientation
                                                                    error:error];
    if (!visionScores) {
        return nil;
    }

    MLMultiArray *results = nil;

    if (geomodelPreds != nil) {
        results = [VCPMLUtils combineAndNormalizeVisionScores:visionScores with:geomodelPreds error:error];
        if (!results) {
            return nil;
        }
    } else {
        results = visionScores;
    }

    // Setup taxonomy
    VCPTaxonomy *taxonomy = [VCPModelProvider taxonomyWithTaxonomyFile:taxonomyPath];
    if (!taxonomy) {
        if (error) *error = VCPMakeError(102, [NSString stringWithFormat:@"Failed to load taxonomy at path: %@", taxonomyPath]);
        return nil;
    }
    [taxonomy deriveTopScoreRatioCutoff:results];
    if (taxonomyRollupCutoff) {
      [taxonomy setTaxonomyRollupCutoff:taxonomyRollupCutoff.floatValue];
    }

    // convert the VCPPredictions in the bestRecentBranch into dicts
    NSMutableArray *predictions = [NSMutableArray array];
    NSArray *bestBranch = [taxonomy inflateTopBranchFromClassification:results visionScores:visionScores geoScores:geomodelPreds];
    for (VCPPrediction *prediction in bestBranch) {
        [predictions addObject:[prediction asDict]];
    }

    // End timestamp
    NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];
#ifdef DEBUG
    NSLog(@"inatVision took %f seconds", timeElapsed);
#endif

    // Create a new dictionary with the predictions under the key "predictions"
    return @{
        @"predictions": predictions,
        @"timeElapsed": @(timeElapsed),
    };
}

@end

