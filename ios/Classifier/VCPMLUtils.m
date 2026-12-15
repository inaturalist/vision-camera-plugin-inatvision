@import Accelerate;

#import "VCPMLUtils.h"

NSErrorDomain const VCPErrorDomain = @"VCPErrorDomain";

NSError *VCPMakeErrorUnderlying(NSInteger code, NSString *description, NSError *underlying) {
    NSMutableDictionary *userInfo = [NSMutableDictionary dictionary];
    if (description != nil) {
        userInfo[NSLocalizedDescriptionKey] = description;
    }
    if (underlying != nil) {
        userInfo[NSUnderlyingErrorKey] = underlying;
    }
    return [NSError errorWithDomain:VCPErrorDomain code:code userInfo:userInfo];
}

NSError *VCPMakeError(NSInteger code, NSString *description) {
    return VCPMakeErrorUnderlying(code, description, nil);
}

NSString *VCPFailedToLoadDescription(NSString *kind, NSString *path, NSError *underlying) {
    NSString *shownPath = path.length > 0 ? path : @"(empty)";
    NSString *base = [NSString stringWithFormat:@"Failed to load %@ at path: %@", kind, shownPath];
    if (underlying.localizedDescription.length > 0) {
        return [NSString stringWithFormat:@"%@: %@", base, underlying.localizedDescription];
    }
    return base;
}

@implementation VCPMLUtils

+ (MLMultiArray * _Nullable)normalizeMultiArray:(MLMultiArray *)mlArray error:(NSError **)error {
    NSInteger count = mlArray.count;
    float *mlData = (float *)mlArray.dataPointer;

    float sum = 0.0;
    vDSP_sve(mlData, 1, &sum, count);

    if (sum != 0) {
        vDSP_vsdiv(mlData, 1, &sum, mlData, 1, count);
    } else {
        if (error) *error = VCPMakeError(3, @"Sum of elements is zero, normalization not possible.");
        return nil;
    }

    return mlArray;
}

+ (MLMultiArray * _Nullable)combineVisionScores:(MLMultiArray *)visionScores
                                           with:(MLMultiArray *)geoScores
                                          error:(NSError **)error {
    // Ensure both arrays have the same shape
    if (![visionScores.shape isEqualToArray:geoScores.shape]) {
        if (error) *error = VCPMakeError(1, @"Arrays must have the same shape");
        return nil;
    }

    // Create a result MLMultiArray with the same shape as the input arrays.
    // Keep the allocator's NSError; it is the reason allocation failed.
    NSError *allocError = nil;
    MLMultiArray *combinedArray = [[MLMultiArray alloc] initWithShape:visionScores.shape
                                                             dataType:MLMultiArrayDataTypeFloat32
                                                                error:&allocError];
    if (!combinedArray) {
        NSString *description = allocError.localizedDescription.length > 0
            ? [NSString stringWithFormat:@"Failed to make combined array: %@", allocError.localizedDescription]
            : @"Failed to make combined array";
        if (error) *error = VCPMakeErrorUnderlying(2, description, allocError);
        return nil;
    }

    // Get the data pointers
    float *visionData = (float *)visionScores.dataPointer;
    float *geoData = (float *)geoScores.dataPointer;
    float *combinedData = (float *)combinedArray.dataPointer;

    // Get the number of elements
    NSInteger count = visionScores.count;

    // Perform element-wise multiplication using vDSP_vmul
    vDSP_vmul(visionData, 1, geoData, 1, combinedData, 1, count);

    return combinedArray;
}

+ (MLMultiArray * _Nullable)combineAndNormalizeVisionScores:(MLMultiArray *)visionScores
                                                       with:(MLMultiArray *)geoScores
                                                      error:(NSError **)error {
    MLMultiArray *combined = [self combineVisionScores:visionScores with:geoScores error:error];
    if (!combined) {
        return nil;
    }
    return [self normalizeMultiArray:combined error:error];
}

@end
