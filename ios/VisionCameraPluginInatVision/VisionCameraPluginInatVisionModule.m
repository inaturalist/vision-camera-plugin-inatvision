@import UIKit;
@import Photos;
@import Vision;
@import CoreML;
@import CoreGraphics;

#import "VCPTaxonomy.h"
#import "VCPPrediction.h"
#import "VCPGeomodel.h"
#import "VCPVisionModel.h"
#import "VCPMLUtils.h"
#import "VCPModelProvider.h"

#import <React/RCTBridgeModule.h>

// When using the name VisionCameraPluginInatVisionModule here the plugin did not work,
// maybe there is some kind of name conflict somewhere. So I changed the name to AwesomeModule
// because it doesn't matter what the name is and it is quite awesome.
@interface AwesomeModule : NSObject <RCTBridgeModule>
@end

static void VCPReject(RCTPromiseRejectBlock reject, NSString *code, NSError *error) {
    NSString *message = error.localizedDescription;
    if (message.length == 0) {
        message = @"Prediction failed";
    }
    reject(code, message, error);
}

@implementation AwesomeModule
RCT_EXPORT_MODULE(VisionCameraPluginInatVision)

// Combines vision scores with optional geomodel scores, inflates predictions
// from the taxonomy and builds the response dictionary.
// Returns nil and sets `error` if combining the scores fails.
- (nullable NSDictionary *)responseForVisionScores:(MLMultiArray *)visionScores
                                     geomodelPreds:(nullable MLMultiArray *)geomodelPreds
                                          taxonomy:(VCPTaxonomy *)taxonomy
                                              mode:(nullable NSString *)mode
                                           options:(NSDictionary *)options
                                         startDate:(NSDate *)startDate
                                             error:(NSError **)error {
    MLMultiArray *results = nil;
    if (geomodelPreds != nil) {
        results = [VCPMLUtils combineAndNormalizeVisionScores:visionScores with:geomodelPreds error:error];
        if (!results) {
            return nil;
        }
    } else {
        results = visionScores;
    }

    [taxonomy deriveTopScoreRatioCutoff:results];

    NSArray *inflated = nil;
    if ([mode isEqualToString:@"COMMON_ANCESTOR"]) {
        inflated = [taxonomy inflateCommonAncestorFromClassification:results visionScores:visionScores geoScores:geomodelPreds];
    } else {
        inflated = [taxonomy inflateTopBranchFromClassification:results visionScores:visionScores geoScores:geomodelPreds];
    }

    // convert the VCPPredictions into dicts
    NSMutableArray *predictions = [NSMutableArray array];
    for (VCPPrediction *prediction in inflated) {
        [predictions addObject:[prediction asDict]];
    }

    // End timestamp
    NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];
    NSLog(@"getPredictionsForImage took %f seconds", timeElapsed);

    // Create a new dictionary with the predictions under the key "predictions"
    // and the options passed in under the key "options"
    return @{
        @"predictions": predictions,
        @"options": options,
        @"timeElapsed": @(timeElapsed),
    };
}

RCT_EXPORT_METHOD(getPredictionsForImage:(NSDictionary *)options
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    // Start timestamp
    NSDate *startDate = [NSDate date];

    // Log args
    NSLog(@"getPredictionsForImage options: %@", options);
    // Destructure image uri out of options
    NSString* uri = options[@"uri"];
    // Destructure version out of options
    NSString* version = options[@"version"];
    // Destructure model path out of options
    NSString* modelPath = options[@"modelPath"];
    // Destructure taxonomy path out of options
    NSString* taxonomyPath = options[@"taxonomyPath"];
    // Destructure location out of options
    NSDictionary *location = options[@"location"];
    // Destructure latitude out of location
    NSNumber *latitude = location[@"latitude"];
    // Destructure longitude out of location
    NSNumber *longitude = location[@"longitude"];
    // Destructure elevation out of location
    NSNumber *elevation = location[@"elevation"];
    // Destructure geomodel path out of options
    NSString *geomodelPath = options[@"geomodelPath"];
    // Destructure mode out of options
    NSString *mode = options[@"mode"];

    MLMultiArray *geomodelPreds = nil;
    if ([options objectForKey:@"useGeomodel"] &&
        [[options objectForKey:@"useGeomodel"] boolValue])
    {
        NSError *loadError = nil;
        VCPGeomodel *geomodel = [VCPModelProvider geomodelWithModelFile:geomodelPath error:&loadError];
        if (!geomodel) {
            VCPReject(reject, @"geomodel_load_error", loadError);
            return;
        }
        NSError *geoError = nil;
        geomodelPreds = [geomodel predictionsForLat:latitude.floatValue
                                                lng:longitude.floatValue
                                          elevation:elevation.floatValue
                                              error:&geoError];
        if (!geomodelPreds) {
            VCPReject(reject, @"geomodel_error", geoError);
            return;
        }
    } else {
        NSLog(@"not doing anything geo related.");
    }

    // Setup taxonomy
    NSError *taxonomyError = nil;
    VCPTaxonomy *taxonomy = [VCPModelProvider taxonomyWithTaxonomyFile:taxonomyPath error:&taxonomyError];
    if (!taxonomy) {
        VCPReject(reject, @"taxonomy_load_error", taxonomyError);
        return;
    }

    // Setup vision model
    NSError *modelError = nil;
    VCPVisionModel *cvModel = [VCPModelProvider visionModelWithModelFile:modelPath error:&modelError];
    if (!cvModel) {
        VCPReject(reject, @"model_load_error", modelError);
        return;
    }

    // If uri starts with ph://, it's a photo library asset
    if ([uri hasPrefix:@"ph://"]) {
      // Convert ph:// path to local identifier
      NSString *localIdentifier = [uri stringByReplacingOccurrencesOfString:@"ph://" withString:@""];

      // Fetch the asset
      PHFetchResult<PHAsset *> *assetResult = [PHAsset fetchAssetsWithLocalIdentifiers:@[localIdentifier] options:nil];
      PHAsset *asset = [assetResult firstObject];
      if (!asset) {
          reject(@"error", @"Asset not found", nil);
          return;
      }

      // Fetch image data
      [[PHImageManager defaultManager] requestImageDataForAsset:asset options:nil resultHandler:^(NSData * _Nullable imageData, NSString * _Nullable dataUTI, UIImageOrientation orientation, NSDictionary * _Nullable info) {
          if (!imageData) {
              reject(@"error", @"Image data not found", nil);
              return;
          }

          NSError *error = nil;
          MLMultiArray *visionScores = [cvModel visionPredictionsForImageData:imageData
                                                                  orientation:orientation
                                                                        error:&error];
          if (!visionScores) {
              VCPReject(reject, @"prediction_error", error);
              return;
          }

          NSDictionary *response = [self responseForVisionScores:visionScores
                                                   geomodelPreds:geomodelPreds
                                                        taxonomy:taxonomy
                                                            mode:mode
                                                         options:options
                                                       startDate:startDate
                                                           error:&error];
          if (!response) {
              VCPReject(reject, @"prediction_error", error);
              return;
          }

          resolve(response);
      }];
    } else {
        // `uri` may be a `file://` URL or a bare filesystem path. `URLWithString:`
        // only parses the former; for a bare path it returns a scheme-less URL that
        // later fails `CGImageSourceCreateWithURL`, and it returns nil for paths
        // containing characters that are invalid in a URL (e.g. spaces). Use
        // `fileURLWithPath:` for anything that isn't already a `file://` URL.
        NSURL *imageURL;
        if ([uri hasPrefix:@"file://"]) {
            imageURL = [NSURL URLWithString:uri];
        } else {
            imageURL = [NSURL fileURLWithPath:uri];
        }
        if (!imageURL) {
            reject(@"invalid_uri", @"Invalid image URI format", nil);
            return;
        }

        // Check if the image format is supported
        CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)imageURL, NULL);
        if (!source) {
            reject(@"invalid_image", @"Image format not supported or file not accessible", nil);
            return;
        }
        CFRelease(source);

        NSError *error = nil;
        MLMultiArray *visionScores = [cvModel visionPredictionsForUrl:imageURL error:&error];
        if (!visionScores) {
            VCPReject(reject, @"prediction_error", error);
            return;
        }

        NSDictionary *response = [self responseForVisionScores:visionScores
                                                 geomodelPreds:geomodelPreds
                                                      taxonomy:taxonomy
                                                          mode:mode
                                                       options:options
                                                     startDate:startDate
                                                         error:&error];
        if (!response) {
            VCPReject(reject, @"prediction_error", error);
            return;
        }

        resolve(response);
    }
}

RCT_EXPORT_METHOD(getPredictionsForLocation:(NSDictionary *)options
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    // Start timestamp
    NSDate *startDate = [NSDate date];
    // Log args
    NSLog(@"getPredictionsForLocation options: %@", options);
    // Destructure taxonomy path out of options
    NSString *taxonomyPath = options[@"taxonomyPath"];
    // Destructure geomodel path out of options
    NSString *geomodelPath = options[@"geomodelPath"];
    // Destructure location out of options
    NSDictionary* location = options[@"location"];
    // Destructure latitude out of location
    NSNumber *latitude = location[@"latitude"];
    // Destructure longitude out of location
    NSNumber *longitude = location[@"longitude"];
    // Destructure elevation out of location
    NSNumber *elevation = location[@"elevation"];

    // Setup taxonomy
    NSError *taxonomyError = nil;
    VCPTaxonomy *taxonomy = [VCPModelProvider taxonomyWithTaxonomyFile:taxonomyPath error:&taxonomyError];
    if (!taxonomy) {
        VCPReject(reject, @"taxonomy_load_error", taxonomyError);
        return;
    }

    NSError *loadError = nil;
    VCPGeomodel *geomodel = [VCPModelProvider geomodelWithModelFile:geomodelPath error:&loadError];
    if (!geomodel) {
        VCPReject(reject, @"geomodel_load_error", loadError);
        return;
    }
    NSError *geoError = nil;
    MLMultiArray *geomodelPreds = [geomodel predictionsForLat:latitude.floatValue
                                                          lng:longitude.floatValue
                                                    elevation:elevation.floatValue
                                                        error:&geoError];
    if (!geomodelPreds) {
        VCPReject(reject, @"geomodel_error", geoError);
        return;
    }

    NSArray *leafScores = [taxonomy expectedNearbyFromClassification:geomodelPreds];

    NSMutableArray *predictions = [NSMutableArray array];
    for (VCPPrediction *prediction in leafScores) {
        [predictions addObject:[prediction asDict]];
    }

    // Time elapsed on the native side; in seconds
    NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];
    NSLog(@"getPredictionsForLocation took %f seconds", timeElapsed);

    // Create a new dictionary with the predictions under the key "predictions"
    // and the options passed in under the key "options"
    resolve(@{
        @"predictions": predictions,
        @"options": options,
        @"timeElapsed": @(timeElapsed),
    });
}

@end
