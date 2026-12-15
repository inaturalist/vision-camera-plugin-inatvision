#import <Foundation/Foundation.h>
#import <math.h>
#import <stdio.h>

#import "VCPGeomodel.h"
#import "VCPMLUtils.h"
#import "VCPTaxonomy.h"

static int failures = 0;

static void expect(BOOL condition, NSString *message) {
    if (!condition) {
        fprintf(stderr, "FAIL %s\n", message.UTF8String);
        failures++;
    }
}

static NSString *WriteTemp(NSString *name, NSString *contents) {
    NSString *path = [NSTemporaryDirectory() stringByAppendingPathComponent:name];
    NSError *error = nil;
    BOOL wrote = [contents writeToFile:path atomically:YES encoding:NSUTF8StringEncoding error:&error];
    expect(wrote, [NSString stringWithFormat:@"write %@: %@", path, error.localizedDescription]);
    return path;
}

static void testTaxonomyLoadFailures(void) {
    NSError *error = nil;
    VCPTaxonomy *taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:nil error:&error];
    expect(taxonomy == nil, @"nil path returns nil");
    expect([error.localizedDescription containsString:@"Failed to load taxonomy at path: (empty)"],
           error.localizedDescription);

    error = nil;
    NSString *missing = [NSTemporaryDirectory() stringByAppendingPathComponent:@"missing-taxonomy.csv"];
    [[NSFileManager defaultManager] removeItemAtPath:missing error:nil];
    taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:missing error:&error];
    expect(taxonomy == nil, @"missing file returns nil");
    expect([error.localizedDescription containsString:@"file does not exist"], error.localizedDescription);
    expect([error.domain isEqualToString:VCPErrorDomain], error.domain);

    error = nil;
    NSString *empty = WriteTemp(@"empty-taxonomy.csv", @"");
    taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:empty error:&error];
    expect(taxonomy == nil, @"empty file returns nil");
    expect([error.localizedDescription containsString:@"file is empty"], error.localizedDescription);

    error = nil;
    NSString *headerOnly = WriteTemp(
        @"header-taxonomy.csv",
        @"parent_taxon_id,taxon_id,rank_level,leaf_class_id,spatial_threshold,geo_threshold,name\n");
    taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:headerOnly error:&error];
    expect(taxonomy == nil, @"header-only file returns nil");
    expect([error.localizedDescription containsString:@"does not contain a taxon list"],
           error.localizedDescription);

    error = nil;
    NSString *directory = [NSTemporaryDirectory() stringByAppendingPathComponent:@"taxonomy-dir"];
    [[NSFileManager defaultManager] createDirectoryAtPath:directory
                              withIntermediateDirectories:YES
                                               attributes:nil
                                                    error:nil];
    taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:directory error:&error];
    expect(taxonomy == nil, @"directory returns nil");
    expect(error.userInfo[NSUnderlyingErrorKey] != nil, @"read error is attached");
    expect([error.localizedDescription containsString:@"Failed to load taxonomy"],
           error.localizedDescription);
}

static void testTaxonomyLoadsAValidFile(void) {
    NSString *csv = @"parent_taxon_id,taxon_id,rank_level,leaf_class_id,spatial_threshold,geo_threshold,name\n"
                    @",48461,70,,,,Animalia\n"
                    @"48461,4956,10,20,0.8,0.009,Ardea herodias\n";
    NSString *path = WriteTemp(@"valid-taxonomy.csv", csv);
    NSError *error = nil;
    VCPTaxonomy *taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:path error:&error];
    expect(taxonomy != nil, error.localizedDescription ?: @"valid taxonomy loaded");
    expect(error == nil, @"valid taxonomy sets no error");
}

static void testGeomodelLoadIncludesCoreMLError(void) {
    NSError *error = nil;
    VCPGeomodel *geomodel = [[VCPGeomodel alloc] initWithModelPath:@"" error:&error];
    expect(geomodel == nil, @"empty geomodel path returns nil");
    expect([error.localizedDescription containsString:@"Failed to load geomodel at path: (empty)"],
           error.localizedDescription);

    error = nil;
    NSString *missing = [NSTemporaryDirectory() stringByAppendingPathComponent:@"missing-geomodel.mlmodel"];
    [[NSFileManager defaultManager] removeItemAtPath:missing error:nil];
    geomodel = [[VCPGeomodel alloc] initWithModelPath:missing error:&error];
    expect(geomodel == nil, @"missing geomodel returns nil");
    expect([error.localizedDescription containsString:@"Failed to load geomodel at path:"],
           error.localizedDescription);
    expect([error.localizedDescription containsString:missing], @"message names the path");
    expect(error.userInfo[NSUnderlyingErrorKey] != nil, @"Core ML error is attached");
    expect([error.domain isEqualToString:VCPErrorDomain], error.domain);

    error = nil;
    NSString *bogus = WriteTemp(@"bogus-geomodel.mlmodel", @"not a model");
    geomodel = [[VCPGeomodel alloc] initWithModelPath:bogus error:&error];
    expect(geomodel == nil, @"bogus geomodel returns nil");
    expect(error.userInfo[NSUnderlyingErrorKey] != nil, @"bogus file keeps the Core ML error");
    expect([error.localizedDescription containsString:@"Failed to load geomodel"],
           error.localizedDescription);
}

static MLMultiArray *Vector(NSArray<NSNumber *> *values, NSError **error) {
    MLMultiArray *array = [[MLMultiArray alloc] initWithShape:@[ @(values.count) ]
                                                     dataType:MLMultiArrayDataTypeFloat32
                                                        error:error];
    if (array == nil) {
        return nil;
    }
    for (NSUInteger i = 0; i < values.count; i++) {
        array[i] = values[i];
    }
    return array;
}

static void testScoreCombination(void) {
    NSError *error = nil;
    MLMultiArray *left = [[MLMultiArray alloc] initWithShape:@[ @2 ]
                                                    dataType:MLMultiArrayDataTypeFloat32
                                                       error:&error];
    MLMultiArray *right = [[MLMultiArray alloc] initWithShape:@[ @3 ]
                                                     dataType:MLMultiArrayDataTypeFloat32
                                                        error:&error];
    expect(left != nil && right != nil, @"shape fixtures allocate");
    MLMultiArray *mismatch = [VCPMLUtils combineAndNormalizeVisionScores:left with:right error:&error];
    expect(mismatch == nil, @"shape mismatch returns nil");
    expect([error.localizedDescription containsString:@"Arrays must have the same shape"],
           error.localizedDescription);
    expect([error.domain isEqualToString:VCPErrorDomain], @"shape error uses VCPErrorDomain");

    error = nil;
    MLMultiArray *zeros = Vector(@[ @0, @0 ], &error);
    MLMultiArray *normalized = [VCPMLUtils normalizeMultiArray:zeros error:&error];
    expect(normalized == nil, @"zero sum returns nil");
    expect([error.localizedDescription containsString:@"normalization not possible"],
           error.localizedDescription);

    error = nil;
    MLMultiArray *vision = Vector(@[ @0.5f, @0.5f ], &error);
    MLMultiArray *geo = Vector(@[ @2, @2 ], &error);
    MLMultiArray *combined = [VCPMLUtils combineAndNormalizeVisionScores:vision with:geo error:&error];
    expect(combined != nil, error.localizedDescription ?: @"combine succeeds");
    expect(fabsf(combined[0].floatValue - 0.5f) < 0.0001f, @"first normalized score");
    expect(fabsf(combined[1].floatValue - 0.5f) < 0.0001f, @"second normalized score");
}

int main(void) {
    @autoreleasepool {
        testTaxonomyLoadFailures();
        testTaxonomyLoadsAValidFile();
        testGeomodelLoadIncludesCoreMLError();
        testScoreCombination();
        if (failures > 0) {
            fprintf(stderr, "%d VCPPipelineTests failed\n", failures);
            return 1;
        }
        printf("VCPPipelineTests ok\n");
        return 0;
    }
}
