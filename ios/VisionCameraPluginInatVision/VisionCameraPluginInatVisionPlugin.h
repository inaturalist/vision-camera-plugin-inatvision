#import <Foundation/Foundation.h>
#import <CoreVideo/CoreVideo.h>

NS_ASSUME_NONNULL_BEGIN

@interface VisionCameraPluginInatVisionPlugin : NSObject

/**
 * Runs the prediction pipeline on a camera frame.
 * @return The response dictionary, or nil with `error` set if any step of the pipeline failed.
 */
- (nullable NSDictionary *)callback:(CVPixelBufferRef)pixelBuffer
                      withArguments:(NSDictionary *)arguments
                              error:(NSError **)error;

@end

NS_ASSUME_NONNULL_END
