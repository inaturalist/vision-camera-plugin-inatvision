#import "VCPInatVisionModel.h"

@import UIKit;
@import Photos;
@import Vision;
@import CoreML;
@import CoreGraphics;

#import "VCPGeomodel.h"
#import "VCPMLUtils.h"
#import "VCPPrediction.h"
#import "VCPTaxonomy.h"
#import "VCPVisionModel.h"

/// Taxa of the best branch need a higher score to be predicted. The same as on
/// Android.
static const double VCPConfidenceThreshold = 0.7;

static NSError* VCPModelError(NSString* message) {
  return [NSError errorWithDomain:@"VisionCameraPluginInatVision" code:1 userInfo:@{NSLocalizedDescriptionKey : message}];
}

/// The normalized product of both scores, or nil with an error when they cannot
/// be combined, e.g. because the models have a different number of taxa.
static MLMultiArray* _Nullable VCPCombineScores(MLMultiArray* visionScores, MLMultiArray* geomodelScores, NSError** error) {
  NSError* combineError = nil;
  MLMultiArray* results = [VCPMLUtils combineVisionScores:visionScores with:geomodelScores error:&combineError];
  if (results != nil) {
    results = [VCPMLUtils normalizeMultiArray:results error:&combineError];
  }
  if (results == nil && error) {
    *error = VCPModelError([NSString stringWithFormat:@"Could not combine the vision and geomodel scores: %@", combineError.localizedDescription]);
  }
  return results;
}

@interface VCPInatVisionModel ()
@property VCPVisionModel* visionModel;
@property VCPTaxonomy* taxonomy;
@property VCPGeomodel* geomodel;
@end

@implementation VCPInatVisionModel

- (nullable instancetype)initWithModelPath:(NSString*)modelPath
                              taxonomyPath:(NSString*)taxonomyPath
                              geomodelPath:(nullable NSString*)geomodelPath
                                     error:(NSError**)error {
  if (self = [super init]) {
    // In the same order and with the same messages as on Android
    NSFileManager* fileManager = [NSFileManager defaultManager];
    NSString* missing = nil;
    NSString* missingPath = nil;
    if (![fileManager isReadableFileAtPath:modelPath]) {
      missing = @"vision model";
      missingPath = modelPath;
    } else if (![fileManager isReadableFileAtPath:taxonomyPath]) {
      missing = @"taxonomy";
      missingPath = taxonomyPath;
    } else if (geomodelPath != nil && ![fileManager isReadableFileAtPath:geomodelPath]) {
      missing = @"geomodel";
      missingPath = geomodelPath;
    }
    if (missing != nil) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Failed to load the %@ at %@", missing, missingPath]);
      }
      return nil;
    }

    self.visionModel = [[VCPVisionModel alloc] initWithModelPath:modelPath];
    if (self.visionModel == nil) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Failed to load the vision model at %@", modelPath]);
      }
      return nil;
    }
    self.taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:taxonomyPath];
    if (self.taxonomy == nil) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Failed to load the taxonomy at %@", taxonomyPath]);
      }
      return nil;
    }
    if (geomodelPath != nil) {
      self.geomodel = [[VCPGeomodel alloc] initWithModelPath:geomodelPath];
      if (self.geomodel == nil) {
        if (error) {
          *error = VCPModelError([NSString stringWithFormat:@"Failed to load the geomodel at %@", geomodelPath]);
        }
        return nil;
      }
    }
  }
  return self;
}

- (BOOL)hasGeomodel {
  return self.geomodel != nil;
}

/// The scores of the geomodel, or nil with an error when it fails, e.g. because
/// the file is another kind of model.
- (nullable MLMultiArray*)geomodelScoresForLat:(float)latitude lng:(float)longitude elevation:(float)elevation error:(NSError**)error {
  MLMultiArray* scores = [self.geomodel predictionsForLat:latitude lng:longitude elevation:elevation];
  if (scores == nil && error) {
    *error = VCPModelError(@"Could not predict with the geomodel");
  }
  return scores;
}

/// Whether a model belongs to the taxonomy: it has one score for every leaf
/// taxon. With the same messages as on Android.
- (BOOL)checkScores:(MLMultiArray*)scores ofModel:(NSString*)model error:(NSError**)error {
  NSUInteger scoreCount = (NSUInteger)scores.count;
  NSString* message = nil;
  if (scoreCount < self.taxonomy.leafCount) {
    message = [NSString stringWithFormat:@"The %@ does not have a score for every taxon of the taxonomy", model];
  } else if (scoreCount > self.taxonomy.leafCount) {
    message = [NSString stringWithFormat:@"The taxonomy does not have a taxon for every score of the %@", model];
  }
  if (message != nil && error) {
    *error = VCPModelError(message);
  }
  return message == nil;
}

/// Everything after the vision model, for a frame or an image: checks and combines
/// the scores and finds the taxa. Without `commonAncestor` these are the taxa of the
/// best branch above the confidence threshold. `bestBranchLeafScore`, which only
/// frames have, is the score of its leaf also when that is not above it.
- (nullable NSDictionary*)resultForVisionScores:(MLMultiArray*)visionScores
                                 geomodelScores:(nullable MLMultiArray*)geomodelScores
                                 commonAncestor:(BOOL)commonAncestor
                        withBestBranchLeafScore:(BOOL)withBestBranchLeafScore
                                      startDate:(NSDate*)startDate
                                          error:(NSError**)error {
  if (![self checkScores:visionScores ofModel:@"vision model" error:error]) {
    return nil;
  }

  // Combine vision scores with geomodel scores
  MLMultiArray* results = visionScores;
  if (geomodelScores != nil) {
    results = VCPCombineScores(visionScores, geomodelScores, error);
    if (results == nil) {
      return nil;
    }
  }

  // Highest combined score of any leaf, before the taxonomy applies its cutoff
  // and re-normalization
  float topLeafCombinedScore = [self.taxonomy deriveTopScoreRatioCutoff:results];

  NSMutableArray* predictions = [NSMutableArray array];
  NSArray<VCPPrediction*>* taxa = commonAncestor
                                      ? [self.taxonomy inflateCommonAncestorFromClassification:results visionScores:visionScores geoScores:geomodelScores]
                                      : [self.taxonomy inflateTopBranchFromClassification:results visionScores:visionScores geoScores:geomodelScores];
  for (VCPPrediction* prediction in taxa) {
    // The common ancestor is found among all taxa
    if (commonAncestor || prediction.score > VCPConfidenceThreshold) {
      [predictions addObject:[prediction asDict]];
    }
  }

  NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];

  NSMutableDictionary* result = [@{
    @"predictions" : predictions,
    @"topLeafCombinedScore" : @(topLeafCombinedScore),
    @"timeElapsed" : @(timeElapsed),
  } mutableCopy];
  if (withBestBranchLeafScore && taxa.count > 0) {
    result[@"bestBranchLeafScore"] = @(taxa.lastObject.score);
  }
  return result;
}

- (nullable NSDictionary*)predictPixelBuffer:(CVPixelBufferRef)pixelBuffer
                                    latitude:(nullable NSNumber*)latitude
                                   longitude:(nullable NSNumber*)longitude
                                   elevation:(nullable NSNumber*)elevation
                                       error:(NSError**)error {
  // Start timestamp
  NSDate* startDate = [NSDate date];

  MLMultiArray* geomodelPreds = nil;
  if (self.geomodel != nil && latitude != nil && longitude != nil && elevation != nil) {
    geomodelPreds = [self geomodelScoresForLat:latitude.floatValue lng:longitude.floatValue elevation:elevation.floatValue error:error];
    if (geomodelPreds == nil) {
      return nil;
    }
  }

  MLMultiArray* visionScores = [self.visionModel visionPredictionsForPixelBuffer:pixelBuffer orientation:UIImageOrientationUp];
  if (visionScores == nil) {
    if (error) {
      // The same message as on Android
      *error = VCPModelError(@"Could not read the image of the frame");
    }
    return nil;
  }
  return [self resultForVisionScores:visionScores geomodelScores:geomodelPreds commonAncestor:NO withBestBranchLeafScore:YES startDate:startDate error:error];
}

- (nullable NSDictionary*)predictImageAtUri:(NSString*)uri
                                   latitude:(nullable NSNumber*)latitude
                                  longitude:(nullable NSNumber*)longitude
                                  elevation:(nullable NSNumber*)elevation
                             commonAncestor:(BOOL)commonAncestor
                                      error:(NSError**)error {
  // Start timestamp
  NSDate* startDate = [NSDate date];

  MLMultiArray* geomodelPreds = nil;
  if (self.geomodel != nil && latitude != nil && longitude != nil && elevation != nil) {
    geomodelPreds = [self geomodelScoresForLat:latitude.floatValue lng:longitude.floatValue elevation:elevation.floatValue error:error];
    if (geomodelPreds == nil) {
      return nil;
    }
  }

  MLMultiArray* visionScores = nil;
  // If uri starts with ph://, it's a photo library asset
  if ([uri hasPrefix:@"ph://"]) {
    // Convert ph:// path to local identifier
    NSString* localIdentifier = [uri stringByReplacingOccurrencesOfString:@"ph://" withString:@""];

    // Fetch the asset
    PHFetchResult<PHAsset*>* assetResult = [PHAsset fetchAssetsWithLocalIdentifiers:@[ localIdentifier ] options:nil];
    PHAsset* asset = [assetResult firstObject];
    if (!asset) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Could not read the image at %@", uri]);
      }
      return nil;
    }

    // Fetch image data. Synchronous, so the handler has run when the request returns
    PHImageRequestOptions* requestOptions = [[PHImageRequestOptions alloc] init];
    requestOptions.synchronous = YES;
    __block NSData* assetData = nil;
    __block UIImageOrientation assetOrientation = UIImageOrientationUp;
    [[PHImageManager defaultManager]
        requestImageDataForAsset:asset
                         options:requestOptions
                   resultHandler:^(NSData* _Nullable imageData, NSString* _Nullable dataUTI, UIImageOrientation orientation, NSDictionary* _Nullable info) {
                     assetData = imageData;
                     assetOrientation = orientation;
                   }];
    if (!assetData) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Could not read the image at %@", uri]);
      }
      return nil;
    }
    visionScores = [self.visionModel visionPredictionsForImageData:assetData orientation:assetOrientation];
  } else {
    // `uri` may be a `file://` URL or a bare filesystem path. `URLWithString:`
    // only parses the former; for a bare path it returns a scheme-less URL that
    // later fails `CGImageSourceCreateWithURL`, and it returns nil for paths
    // containing characters that are invalid in a URL (e.g. spaces). Use
    // `fileURLWithPath:` for anything that isn't already a `file://` URL.
    NSURL* imageURL;
    if ([uri hasPrefix:@"file://"]) {
      imageURL = [NSURL URLWithString:uri];
    } else {
      imageURL = [NSURL fileURLWithPath:uri];
    }
    if (!imageURL) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Could not read the image at %@", uri]);
      }
      return nil;
    }

    // Check if the image format is supported
    CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)imageURL, NULL);
    if (!source) {
      if (error) {
        *error = VCPModelError([NSString stringWithFormat:@"Could not read the image at %@", uri]);
      }
      return nil;
    }
    CFRelease(source);

    visionScores = [self.visionModel visionPredictionsForUrl:imageURL];
  }

  if (visionScores == nil) {
    if (error) {
      *error = VCPModelError([NSString stringWithFormat:@"Could not read the image at %@", uri]);
    }
    return nil;
  }
  return [self resultForVisionScores:visionScores
                      geomodelScores:geomodelPreds
                      commonAncestor:commonAncestor
             withBestBranchLeafScore:NO
                           startDate:startDate
                               error:error];
}

- (nullable NSDictionary*)predictLocationWithLatitude:(double)latitude longitude:(double)longitude elevation:(double)elevation error:(NSError**)error {
  NSDate* startDate = [NSDate date];

  MLMultiArray* geomodelPreds = [self geomodelScoresForLat:(float)latitude lng:(float)longitude elevation:(float)elevation error:error];
  if (geomodelPreds == nil) {
    return nil;
  }
  if (![self checkScores:geomodelPreds ofModel:@"geomodel" error:error]) {
    return nil;
  }
  NSArray* leafScores = [self.taxonomy expectedNearbyFromClassification:geomodelPreds];

  NSMutableArray* predictions = [NSMutableArray array];
  for (VCPPrediction* prediction in leafScores) {
    [predictions addObject:[prediction asDict]];
  }

  NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];

  return @{
    @"predictions" : predictions,
    @"timeElapsed" : @(timeElapsed),
  };
}

@end
