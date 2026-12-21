#import "VCPInatVisionModel.h"

@import UIKit;
@import Vision;
@import CoreML;
@import CoreGraphics;

#import "VCPGeomodel.h"
#import "VCPMLUtils.h"
#import "VCPPrediction.h"
#import "VCPTaxonomy.h"
#import "VCPVisionModel.h"

static NSError* VCPModelError(NSString* message) {
  return [NSError errorWithDomain:@"VisionCameraPluginInatVision" code:1 userInfo:@{NSLocalizedDescriptionKey : message}];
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

- (NSDictionary*)predictPixelBuffer:(CVPixelBufferRef)pixelBuffer
                           latitude:(nullable NSNumber*)latitude
                          longitude:(nullable NSNumber*)longitude
                          elevation:(nullable NSNumber*)elevation
               taxonomyRollupCutoff:(nullable NSNumber*)taxonomyRollupCutoff {
  // Start timestamp
  NSDate* startDate = [NSDate date];

  MLMultiArray* geomodelPreds = nil;
  if (self.geomodel != nil && latitude != nil && longitude != nil && elevation != nil) {
    geomodelPreds = [self.geomodel predictionsForLat:latitude.floatValue lng:longitude.floatValue elevation:elevation.floatValue];
  }

  MLMultiArray* visionScores = [self.visionModel visionPredictionsForPixelBuffer:pixelBuffer orientation:UIImageOrientationUp];

  MLMultiArray* results = nil;
  if (geomodelPreds != nil) {
    NSError* err = nil;
    results = [VCPMLUtils combineVisionScores:visionScores with:geomodelPreds error:&err];
    results = [VCPMLUtils normalizeMultiArray:results error:&err];
  } else {
    results = visionScores;
  }

  // Highest combined score of any leaf, before the taxonomy applies its cutoff
  // and re-normalization
  float topLeafCombinedScore = [self.taxonomy deriveTopScoreRatioCutoff:results];
  if (taxonomyRollupCutoff) {
    [self.taxonomy setTaxonomyRollupCutoff:taxonomyRollupCutoff.floatValue];
  }

  NSMutableArray* predictions = [NSMutableArray array];
  NSArray* bestBranch = [self.taxonomy inflateTopBranchFromClassification:results visionScores:visionScores geoScores:geomodelPreds];
  for (VCPPrediction* prediction in bestBranch) {
    [predictions addObject:[prediction asDict]];
  }

  NSTimeInterval timeElapsed = [[NSDate date] timeIntervalSinceDate:startDate];

  return @{
    @"predictions" : predictions,
    @"topLeafCombinedScore" : @(topLeafCombinedScore),
    @"timeElapsed" : @(timeElapsed),
  };
}

- (NSDictionary*)predictLocationWithLatitude:(double)latitude longitude:(double)longitude elevation:(double)elevation {
  NSDate* startDate = [NSDate date];

  MLMultiArray* geomodelPreds = [self.geomodel predictionsForLat:(float)latitude lng:(float)longitude elevation:(float)elevation];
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
