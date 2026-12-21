#import <CoreVideo/CoreVideo.h>
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// The vision model, taxonomy and, when given, geomodel of one set of model files.
/// The only class of the classifier that Swift sees.
@interface VCPInatVisionModel : NSObject

@property(readonly) BOOL hasGeomodel;

- (nullable instancetype)initWithModelPath:(NSString*)modelPath
                              taxonomyPath:(NSString*)taxonomyPath
                              geomodelPath:(nullable NSString*)geomodelPath
                                     error:(NSError**)error;

/// Predicts on a frame. The location is used for the geomodel when all three of
/// its values are given. Returns `predictions`, `topLeafCombinedScore` and
/// `timeElapsed`.
- (NSDictionary*)predictPixelBuffer:(CVPixelBufferRef)pixelBuffer
                           latitude:(nullable NSNumber*)latitude
                          longitude:(nullable NSNumber*)longitude
                          elevation:(nullable NSNumber*)elevation
               taxonomyRollupCutoff:(nullable NSNumber*)taxonomyRollupCutoff;

/// The leaf taxa the geomodel expects at the location. Returns `predictions`
/// and `timeElapsed`. Needs a geomodel.
- (NSDictionary*)predictLocationWithLatitude:(double)latitude longitude:(double)longitude elevation:(double)elevation;

@end

NS_ASSUME_NONNULL_END
