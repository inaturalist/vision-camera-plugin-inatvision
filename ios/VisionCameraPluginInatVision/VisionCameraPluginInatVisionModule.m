@import UIKit;
@import Photos;
@import Vision;
@import CoreML;
@import CoreGraphics;

#import "VCPGeomodel.h"
#import "VCPMLUtils.h"
#import "VCPModelProvider.h"
#import "VCPPrediction.h"
#import "VCPTaxonomy.h"
#import "VCPVisionModel.h"

#import <React/RCTBridgeModule.h>

// When using the name VisionCameraPluginInatVisionModule here the plugin did not work,
// maybe there is some kind of name conflict somewhere. So I changed the name to AwesomeModule
// because it doesn't matter what the name is and it is quite awesome.
@interface AwesomeModule : NSObject <RCTBridgeModule>
@end

@implementation AwesomeModule
RCT_EXPORT_MODULE(VisionCameraPluginInatVision)

@end
