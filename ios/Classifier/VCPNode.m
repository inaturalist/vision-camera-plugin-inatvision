//
//  VCPNode.m
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 3/13/19.
//  Copyright © 2023 iNaturalist. All rights reserved.
//

#import "VCPNode.h"

@interface VCPNode ()

@end

@implementation VCPNode

// Initialize the node from a taxonomy CSV row, mirroring Node.java on Android.
// Columns are looked up by header name, so files with additional columns or a
// different column order work too. The row is split into at most as many fields
// as there are headers, so the last column (name) may contain commas.
- (instancetype)initWithHeaders:(NSArray<NSString *> *)headers line:(NSString *)line {
    if (self = [super init]) {
        NSMutableArray<NSString *> *parts = [[line componentsSeparatedByString:@","] mutableCopy];
        if (parts.count > headers.count && headers.count > 0) {
            NSRange rest = NSMakeRange(headers.count - 1, parts.count - headers.count + 1);
            NSString *last = [[parts subarrayWithRange:rest] componentsJoinedByString:@","];
            [parts replaceObjectsInRange:rest withObjectsFromArray:@[last]];
        }

        NSString *(^field)(NSString *) = ^NSString *(NSString *header) {
            NSUInteger index = [headers indexOfObject:header];
            if (index == NSNotFound || index >= parts.count) {
                return nil;
            }
            NSString *value = parts[index];
            return value.length > 0 ? value : nil;
        };

        NSString *parentTaxonId = field(@"parent_taxon_id");
        if (parentTaxonId) {
            self.parentTaxonId = @(parentTaxonId.longLongValue);
        }

        NSString *taxonId = field(@"taxon_id");
        if (taxonId) {
            self.taxonId = @(taxonId.longLongValue);
        }

        NSString *rank = field(@"rank_level");
        if (rank) {
            // rank_level is not always an integer, e.g. 34.5 for parvorder
            double rankValue = rank.doubleValue;
            self.rank = (rankValue == floor(rankValue)) ? @((long long)rankValue) : @(rankValue);
        }

        NSString *leafId = field(@"leaf_class_id");
        if (leafId) {
            self.leafId = @(leafId.longLongValue);
        }

        NSString *name = field(@"name");
        if (name) {
            self.name = name;
        }

        // Added by scripts/createTaxonomy.js from the geomodel thresholds file.
        // spatial_threshold, when still present, is not a threshold.
        NSString *geoThreshold = field(@"geo_threshold");
        if (geoThreshold) {
            self.geoThreshold = @(geoThreshold.doubleValue);
        }

        self.children = [NSMutableArray array];
    }

    return self;
}

- (instancetype)init {
    if (self = [super init]) {
        self.children = [NSMutableArray array];
    }
    return self;
}

- (void)addChild:(VCPNode *)child {
    [self.children addObject:child];
}

- (NSDictionary *)asDict {
    NSDictionary *dict = @{
                            @"taxon_id": self.taxonId,
                            @"rank_level": self.rank,
                            };

    NSMutableDictionary *mutableDict = [dict mutableCopy];
    if (self.leafId) {
        mutableDict[@"leaf_id"] = self.leafId;
    }
    if (self.name) {
        mutableDict[@"name"] = self.name;
    }
    if (self.geoThreshold) {
        mutableDict[@"geo_threshold"] = self.geoThreshold;
    }

    return [NSDictionary dictionaryWithDictionary:mutableDict];
}

- (BOOL)isEqual:(id)object {
    if ([object isKindOfClass:[VCPNode class]]) {
        return NO;
    }
    VCPNode *otherNode = (VCPNode *)object;
    return otherNode.taxonId == self.taxonId;
}

@end
