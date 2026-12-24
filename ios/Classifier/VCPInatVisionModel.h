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
/// its values are given. Returns `predictions`, the taxa of the best branch above
/// the confidence threshold, `topLeafCombinedScore`, `bestBranchLeafScore`, unless
/// no taxon is left, and `timeElapsed`. Or nil with an error when the frame cannot
/// be read, the geomodel fails, the scores of both models cannot be combined or
/// the vision model does not belong to the taxonomy.
- (nullable NSDictionary*)predictPixelBuffer:(CVPixelBufferRef)pixelBuffer
                                    latitude:(nullable NSNumber*)latitude
                                   longitude:(nullable NSNumber*)longitude
                                   elevation:(nullable NSNumber*)elevation
                                       error:(NSError**)error;

/// Predicts on an image: a file path, a `file://` URL or a `ph://` photo library
/// asset. Blocks until the image is read, so not for the main thread. Returns
/// the same as for a frame without `bestBranchLeafScore`, with every taxon above
/// the cutoff instead of the best branch when `commonAncestor` is set, or nil with
/// an error when the image cannot be read, the geomodel fails, the scores of both
/// models cannot be combined or the vision model does not belong to the taxonomy.
- (nullable NSDictionary*)predictImageAtUri:(NSString*)uri
                                   latitude:(nullable NSNumber*)latitude
                                  longitude:(nullable NSNumber*)longitude
                                  elevation:(nullable NSNumber*)elevation
                             commonAncestor:(BOOL)commonAncestor
                                      error:(NSError**)error;

/// The leaf taxa the geomodel expects at the location. Returns `predictions`
/// and `timeElapsed`, or nil with an error when the geomodel fails or does not
/// belong to the taxonomy. Needs a geomodel.
- (nullable NSDictionary*)predictLocationWithLatitude:(double)latitude longitude:(double)longitude elevation:(double)elevation error:(NSError**)error;

@end

NS_ASSUME_NONNULL_END
