//
//  VCPVisionModel.m
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 10/18/24.
//  Copyright © 2024 iNaturalist. All rights reserved.
//

#import "VCPVisionModel.h"
#import "VCPMLUtils.h"

@implementation VCPVisionModel

- (instancetype _Nullable)initWithModelPath:(NSString *)modelPath {
    if (self = [super init]) {
        NSURL *visionModelUrl = [NSURL fileURLWithPath:modelPath];
        if (!visionModelUrl) {
            NSLog(@"no file for vision model");
            return nil;
        }

        NSError *loadError = nil;
        self.cvModel = [MLModel modelWithContentsOfURL:visionModelUrl error:&loadError];
        if (loadError) {
            NSString *errString = [NSString stringWithFormat:@"error loading cv model: %@",
                                   loadError.localizedDescription];
            NSLog(@"%@", errString);
            return nil;
        }
        if (!self.cvModel) {
            NSLog(@"unable to make cv model");
            return nil;
        }

        NSError *modelError = nil;
        self.visionModel = [VNCoreMLModel modelForMLModel:self.cvModel
                                                    error:&modelError];
        if (!self.visionModel) {
            NSLog(@"error making Vision model: %@", modelError.localizedDescription);
            return nil;
        }

        self.classification = [[VNCoreMLRequest alloc] initWithModel:self.visionModel];
        self.classification.imageCropAndScaleOption = VNImageCropAndScaleOptionCenterCrop;
        self.requests = @[ self.classification ];
    }

    return self;
}

- (MLMultiArray * _Nullable)performVisionRequestsWithHandler:(VNImageRequestHandler *)handler
                                                       error:(NSError **)error {
    if (![handler performRequests:self.requests error:error]) {
        return nil;
    }

    VNCoreMLRequest *request = self.requests.firstObject;
    id firstResult = request.results.firstObject;
    if (![firstResult isKindOfClass:[VNCoreMLFeatureValueObservation class]]) {
        if (error) *error = VCPMakeError(20, @"Vision request returned no feature value observation");
        return nil;
    }
    MLMultiArray *scores = ((VNCoreMLFeatureValueObservation *)firstResult).featureValue.multiArrayValue;
    if (!scores) {
        if (error) *error = VCPMakeError(21, @"Vision model output is not a multi-array");
        return nil;
    }

    return scores;
}

- (MLMultiArray * _Nullable)visionPredictionsForPixelBuffer:(CVPixelBufferRef)pixBuf
                                                orientation:(UIImageOrientation)orient
                                                      error:(NSError **)error {
    CGImagePropertyOrientation cgOrient = [self cgOrientationFor:orient];
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCVPixelBuffer:pixBuf
                                                                              orientation:cgOrient
                                                                                  options:@{}];
    return [self performVisionRequestsWithHandler:handler error:error];
}

- (MLMultiArray * _Nullable)visionPredictionsForImageData:(NSData *)imageData
                                              orientation:(UIImageOrientation)orient
                                                    error:(NSError **)error {
    CGImagePropertyOrientation cgOrient = [self cgOrientationFor:orient];
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithData:imageData
                                                                    orientation:cgOrient
                                                                    options:@{}];
    return [self performVisionRequestsWithHandler:handler error:error];
}

- (MLMultiArray * _Nullable)visionPredictionsForUrl:(NSURL *)url error:(NSError **)error {
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithURL:url
                                                                    options:@{}];
    return [self performVisionRequestsWithHandler:handler error:error];
}

- (CGImagePropertyOrientation)cgOrientationFor:(UIImageOrientation)uiOrientation {
    switch (uiOrientation) {
        case UIImageOrientationUp: return kCGImagePropertyOrientationUp;
        case UIImageOrientationDown: return kCGImagePropertyOrientationDown;
        case UIImageOrientationLeft: return kCGImagePropertyOrientationLeft;
        case UIImageOrientationRight: return kCGImagePropertyOrientationRight;
        case UIImageOrientationUpMirrored: return kCGImagePropertyOrientationUpMirrored;
        case UIImageOrientationDownMirrored: return kCGImagePropertyOrientationDownMirrored;
        case UIImageOrientationLeftMirrored: return kCGImagePropertyOrientationLeftMirrored;
        case UIImageOrientationRightMirrored: return kCGImagePropertyOrientationRightMirrored;
    }
}

@end

