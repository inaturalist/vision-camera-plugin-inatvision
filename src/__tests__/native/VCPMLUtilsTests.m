#import <Foundation/Foundation.h>
#import <CoreML/CoreML.h>
#import <math.h>
#import <stdio.h>

#import "VCPMLUtils.h"

static int failures = 0;

#define CHECK(condition, message)                                              \
    do {                                                                       \
        if (!(condition)) {                                                    \
            fprintf(stderr, "FAIL %s\n", message);                             \
            failures++;                                                        \
        }                                                                      \
    } while (0)

static MLMultiArray *ArrayFrom(NSArray<NSNumber *> *values, MLMultiArrayDataType dataType) {
    MLMultiArray *array = [[MLMultiArray alloc] initWithShape:@[ @(values.count) ]
                                                     dataType:dataType
                                                        error:nil];
    for (NSUInteger i = 0; i < values.count; i++) {
        array[i] = values[i];
    }
    return array;
}

static MLMultiArray *FloatArray(NSArray<NSNumber *> *values) {
    return ArrayFrom(values, MLMultiArrayDataTypeFloat32);
}

static BOOL Near(NSNumber *actual, double expected) {
    return actual != nil && fabs(actual.doubleValue - expected) < 1e-6;
}

// The same steps the plugin runs when the geomodel is used
static MLMultiArray *Combined(MLMultiArray *vision, MLMultiArray *geo) {
    NSError *error = nil;
    MLMultiArray *combined = [VCPMLUtils combineVisionScores:vision with:geo error:&error];
    return [VCPMLUtils normalizeMultiArray:combined error:&error];
}

static void testMaxOfNothingIsNil(void) {
    CHECK([VCPMLUtils maxValueOfMultiArray:nil] == nil, "max of nil");
    CHECK([VCPMLUtils maxValueOfMultiArray:FloatArray(@[])] == nil, "max of empty");
}

static void testMaxFindsTheLargestValue(void) {
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:FloatArray(@[ @0.1, @0.7, @0.2 ])], 0.7f), "max in the middle");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:FloatArray(@[ @0.9, @0.05, @0.05 ])], 0.9f), "max first");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:FloatArray(@[ @0.05, @0.05, @0.9 ])], 0.9f), "max last");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:FloatArray(@[ @0, @0 ])], 0), "all zero");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:FloatArray(@[ @-2, @-1 ])], -1), "all negative");
}

static void testMaxReadsOtherDataTypes(void) {
    MLMultiArray *doubles = ArrayFrom(@[ @0.1, @0.7, @0.2 ], MLMultiArrayDataTypeDouble);
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:doubles], 0.7), "max of doubles");
    MLMultiArray *negativeDoubles = ArrayFrom(@[ @-2, @-1 ], MLMultiArrayDataTypeDouble);
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:negativeDoubles], -1), "max of negative doubles");
}

static void testMaxDoesNotModifyItsInput(void) {
    MLMultiArray *scores = FloatArray(@[ @0.3, @0.1, @0.6 ]);
    [VCPMLUtils maxValueOfMultiArray:scores];
    CHECK(Near(scores[0], 0.3f) && Near(scores[1], 0.1f) && Near(scores[2], 0.6f), "input unchanged");
}

static void testCombinedScoresAreNormalized(void) {
    MLMultiArray *combined = Combined(FloatArray(@[ @0.5, @0.3, @0.2 ]), FloatArray(@[ @0.2, @0.2, @0.2 ]));
    // A uniform geo score cancels out in the normalization
    CHECK(Near(combined[0], 0.5), "first combined score");
    CHECK(Near(combined[1], 0.3), "second combined score");
    CHECK(Near(combined[2], 0.2), "third combined score");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:combined], 0.5), "top combined score");
}

static void testTopCombinedScoreCanBelongToAnotherLeafThanTopVisionScore(void) {
    MLMultiArray *vision = FloatArray(@[ @0.6, @0.4 ]);
    MLMultiArray *combined = Combined(vision, FloatArray(@[ @0.1, @0.9 ]));
    // 0.06 and 0.36 normalize to 1/7 and 6/7
    CHECK(Near(combined[0], 1.0 / 7.0), "unlikely leaf");
    CHECK(Near(combined[1], 6.0 / 7.0), "likely leaf");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:combined], 6.0 / 7.0), "top combined score");
    CHECK(Near([VCPMLUtils maxValueOfMultiArray:vision], 0.6f), "vision scores unchanged");
}

int main(void) {
    @autoreleasepool {
        testMaxOfNothingIsNil();
        testMaxFindsTheLargestValue();
        testMaxReadsOtherDataTypes();
        testMaxDoesNotModifyItsInput();
        testCombinedScoresAreNormalized();
        testTopCombinedScoreCanBelongToAnotherLeafThanTopVisionScore();
        if (failures > 0) {
            fprintf(stderr, "%d VCPMLUtilsTests failed\n", failures);
            return 1;
        }
        printf("VCPMLUtilsTests ok\n");
        return 0;
    }
}
