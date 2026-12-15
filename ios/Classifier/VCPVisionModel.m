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

- (instancetype _Nullable)initWithModelPath:(NSString *)modelPath error:(NSError **)error {
    if (self = [super init]) {
        if (modelPath.length == 0) {
            if (error) *error = VCPMakeError(101, VCPFailedToLoadDescription(@"vision model", modelPath, nil));
            return nil;
        }

        NSURL *visionModelUrl = [NSURL fileURLWithPath:modelPath];
        NSError *loadError = nil;
        self.cvModel = [MLModel modelWithContentsOfURL:visionModelUrl error:&loadError];
        if (!self.cvModel || loadError) {
            if (error) {
                *error = VCPMakeErrorUnderlying(101,
                                                VCPFailedToLoadDescription(@"vision model", modelPath, loadError),
                                                loadError);
            }
            return nil;
        }

        NSError *modelError = nil;
        self.visionModel = [VNCoreMLModel modelForMLModel:self.cvModel
                                                    error:&modelError];
        if (!self.visionModel || modelError) {
            if (error) {
                *error = VCPMakeErrorUnderlying(101,
                                                VCPFailedToLoadDescription(@"vision model", modelPath, modelError),
                                                modelError);
            }
            return nil;
        }
    }

    return self;
}

- (MLMultiArray * _Nullable)performVisionRequestsWithHandler:(VNImageRequestHandler *)handler
                                                       error:(NSError **)error {
    // performRequests:error: reports scheduling failures. The request's own failure
    // is delivered to the completion handler, which runs before performRequests returns.
    __block NSError *requestError = nil;
    VNCoreMLRequest *classification = [[VNCoreMLRequest alloc] initWithModel:self.visionModel
                                                            completionHandler:^(VNRequest *request, NSError *completionError) {
        (void)request;
        requestError = completionError;
    }];
    classification.imageCropAndScaleOption = VNImageCropAndScaleOptionCenterCrop;

    NSError *schedulingError = nil;
    BOOL performed = [handler performRequests:@[classification] error:&schedulingError];
    if (requestError || !performed) {
        if (error) *error = requestError ?: schedulingError ?: VCPMakeError(20, @"Vision request failed");
        return nil;
    }

    id firstResult = classification.results.firstObject;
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

