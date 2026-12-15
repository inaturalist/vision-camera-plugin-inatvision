#import <Foundation/Foundation.h>
@import CoreML;

NS_ASSUME_NONNULL_BEGIN

/** Error domain for failures in the prediction pipeline (model loading, inference, score handling). */
FOUNDATION_EXPORT NSErrorDomain const VCPErrorDomain;

/** Convenience to build an NSError in VCPErrorDomain with a localized description. */
FOUNDATION_EXPORT NSError *VCPMakeError(NSInteger code, NSString *description);

/** Same as VCPMakeError, attaching `underlying` when it is non-nil. */
FOUNDATION_EXPORT NSError *VCPMakeErrorUnderlying(NSInteger code, NSString *description, NSError * _Nullable underlying);

/**
 * "Failed to load <kind> at path: <path>", plus the underlying localized description when present.
 * An empty path is shown as "(empty)".
 */
FOUNDATION_EXPORT NSString *VCPFailedToLoadDescription(NSString *kind, NSString * _Nullable path, NSError * _Nullable underlying);

@interface VCPMLUtils : NSObject

/**
 * Normalizes the values in an MLMultiArray by dividing each element by the sum of all elements.
 * @param mlArray The MLMultiArray to normalize
 * @param error Pointer to an NSError object that will be set if an error occurs
 * @return The normalized MLMultiArray, or nil if an error occurred
 */
+ (MLMultiArray * _Nullable)normalizeMultiArray:(MLMultiArray *)mlArray error:(NSError **)error;

/**
 * Combines two MLMultiArray objects by element-wise multiplication.
 * @param visionScores The first MLMultiArray (typically vision model scores)
 * @param geoScores The second MLMultiArray (typically geo model scores)
 * @param error Pointer to an NSError object that will be set if an error occurs
 * @return The combined MLMultiArray, or nil if an error occurred
 */
+ (MLMultiArray * _Nullable)combineVisionScores:(MLMultiArray *)visionScores
                                           with:(MLMultiArray *)geoScores
                                          error:(NSError **)error;

/**
 * Combines vision and geo scores by element-wise multiplication and normalizes the result.
 * @return The combined, normalized MLMultiArray, or nil if an error occurred
 */
+ (MLMultiArray * _Nullable)combineAndNormalizeVisionScores:(MLMultiArray *)visionScores
                                                       with:(MLMultiArray *)geoScores
                                                      error:(NSError **)error;

@end

NS_ASSUME_NONNULL_END
