#import <Foundation/Foundation.h>
#import <stdio.h>

#import "VCPNode.h"

static int failures = 0;

#define CHECK(condition, message)                                              \
    do {                                                                       \
        if (!(condition)) {                                                    \
            fprintf(stderr, "FAIL %s\n", message);                             \
            failures++;                                                        \
        }                                                                      \
    } while (0)

static VCPNode *NodeFrom(NSArray<NSString *> *headers, NSString *line) {
    return [[VCPNode alloc] initWithHeaders:headers line:line];
}

// scripts/createTaxonomy.js keeps any leftover spatial_threshold column,
// appends geo_threshold, and moves name to the end.
static NSArray<NSString *> *ScriptHeaders(void) {
    return @[
        @"parent_taxon_id",
        @"taxon_id",
        @"rank_level",
        @"leaf_class_id",
        @"spatial_threshold",
        @"geo_threshold",
        @"name"
    ];
}

static void testScriptCsvUsesGeoThreshold(void) {
    VCPNode *root = NodeFrom(ScriptHeaders(), @",1,70,,,,Animalia");
    CHECK(root.parentTaxonId == nil, "empty parent");
    CHECK(root.taxonId.longLongValue == 1, "taxon id");
    CHECK(root.rank.longLongValue == 70, "rank");
    CHECK(strcmp(root.rank.objCType, @encode(double)) != 0, "whole rank is integral");
    CHECK(root.leafId == nil, "missing leaf id");
    CHECK(root.geoThreshold == nil, "empty geo_threshold");
    CHECK([root.name isEqualToString:@"Animalia"], "name");

    VCPNode *leaf = NodeFrom(ScriptHeaders(), @"4950,4956,10,20,0.8,0.009,Ardea herodias");
    CHECK(leaf.parentTaxonId.longLongValue == 4950, "parent id");
    CHECK(leaf.taxonId.longLongValue == 4956, "leaf taxon id");
    CHECK(leaf.leafId.longLongValue == 20, "leaf id");
    CHECK(leaf.geoThreshold.doubleValue == 0.009, "geo_threshold");
    CHECK([leaf.name isEqualToString:@"Ardea herodias"], "leaf name");
}

static void testSpatialThresholdAloneIsIgnored(void) {
    NSArray<NSString *> *headers = @[
        @"parent_taxon_id",
        @"taxon_id",
        @"rank_level",
        @"leaf_class_id",
        @"iconic_class_id",
        @"spatial_class_id",
        @"spatial_threshold",
        @"name"
    ];
    VCPNode *leaf = NodeFrom(headers, @"4950,4956,10,20,5,20,0.009,Ardea herodias");
    CHECK(leaf.geoThreshold == nil, "spatial_threshold is not geo_threshold");
    CHECK([leaf.name isEqualToString:@"Ardea herodias"], "name");
    CHECK(leaf.leafId.longLongValue == 20, "leaf id");
}

static void testEmptyGeoThresholdStaysEmpty(void) {
    VCPNode *node = NodeFrom(ScriptHeaders(), @"1,2,10,4,0.8,,Plain");
    CHECK(node.geoThreshold == nil, "empty geo_threshold");
    CHECK([node.name isEqualToString:@"Plain"], "name");
}

static void testCommaInNameDoesNotShiftEarlierColumns(void) {
    VCPNode *node = NodeFrom(ScriptHeaders(), @"1,2,10,4,0.8,0.25,Crow, Common");
    CHECK(node.geoThreshold.doubleValue == 0.25, "threshold before a comma name");
    CHECK([node.name isEqualToString:@"Crow, Common"], "comma name");
    CHECK(node.rank.longLongValue == 10, "rank before a comma name");
    CHECK(node.leafId.longLongValue == 4, "leaf id before a comma name");
}

static void testFractionalRankIsPreserved(void) {
    NSArray<NSString *> *headers = @[ @"taxon_id", @"rank_level", @"geo_threshold", @"name" ];
    VCPNode *node = NodeFrom(headers, @"9,34.5,0.1,Parvorder");
    CHECK(node.rank.doubleValue == 34.5, "rank 34.5");
    CHECK(strcmp(node.rank.objCType, @encode(double)) == 0, "fractional rank is double");
    CHECK(node.geoThreshold.doubleValue == 0.1, "geo_threshold");
    CHECK(node.taxonId.longLongValue == 9, "taxon id");
}

int main(void) {
    @autoreleasepool {
        testScriptCsvUsesGeoThreshold();
        testSpatialThresholdAloneIsIgnored();
        testEmptyGeoThresholdStaysEmpty();
        testCommaInNameDoesNotShiftEarlierColumns();
        testFractionalRankIsPreserved();
        if (failures > 0) {
            fprintf(stderr, "%d VCPNodeTests failed\n", failures);
            return 1;
        }
        printf("VCPNodeTests ok\n");
        return 0;
    }
}
