#import <CoreVideo/CoreVideo.h>
#import <Foundation/Foundation.h>

@interface VisionCameraPluginInatVisionPlugin : NSObject

- (id)callback:(CVPixelBufferRef)pixelBuffer withArguments:(NSDictionary*)arguments;

@end
