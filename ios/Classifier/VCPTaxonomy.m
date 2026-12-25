//
//  VCPTaxonomy.m
//  VisionCameraPluginInatVision
//
//  Created by Alex Shepard on 3/13/19.
//  Copyright © 2023 iNaturalist. All rights reserved.
//
@import Accelerate;
@import CoreGraphics;

#import "VCPTaxonomy.h"
#import "VCPNode.h"
#import "VCPPrediction.h"

@interface VCPTaxonomy ()
@property NSArray* nodes;
@property NSDictionary* nodesByTaxonId;
// this is a convenience array for testing
@property NSArray* leaves;
@property VCPNode* life;
@property float taxonomyRollupCutoff;
@end

// The scores of the taxa that are left after the cutoff, by taxon id. There are no
// geo scores without a geomodel, and no geo threshold when neither the taxon nor a
// leaf below it that is left has one.
@interface VCPTaxonScores : NSObject
@property(nonatomic, readonly) NSDictionary<NSNumber*, NSNumber*>* combined;
@property(nonatomic, readonly) NSDictionary<NSNumber*, NSNumber*>* vision;
@property(nonatomic, readonly) NSDictionary<NSNumber*, NSNumber*>* geo;
@property(nonatomic, readonly) NSDictionary<NSNumber*, NSNumber*>* geoThresholds;
@end

@implementation VCPTaxonScores

- (instancetype)initWithCombined:(NSDictionary<NSNumber*, NSNumber*>*)combined
                          vision:(NSDictionary<NSNumber*, NSNumber*>*)vision
                             geo:(NSDictionary<NSNumber*, NSNumber*>*)geo
                   geoThresholds:(NSDictionary<NSNumber*, NSNumber*>*)geoThresholds {
  if (self = [super init]) {
    _combined = [combined copy];
    _vision = [vision copy];
    _geo = [geo copy];
    _geoThresholds = [geoThresholds copy];
  }
  return self;
}

@end

// The number as a 32 bit float, as the scores are computed. Nil stays nil.
static NSNumber* VCPFloatNumber(NSNumber* number) {
  return number != nil ? @(number.floatValue) : nil;
}

@implementation VCPTaxonomy

- (nullable instancetype)initWithTaxonomyFile:(NSString*)taxaFile {
  if (self = [super init]) {
    if (taxaFile == nil) {
      return nil;
    }

    NSError* readError = nil;
    NSString* taxonomyCsv = [NSString stringWithContentsOfFile:taxaFile encoding:NSUTF8StringEncoding error:&readError];
    if (taxonomyCsv == nil) {
      NSLog(@"error reading from %@: %@", taxaFile, readError.localizedDescription);
      return nil;
    }

    // Parse the taxonomy CSV written by scripts/createTaxonomy.js.
    // It adds geo_threshold and moves name to the last column.
    NSMutableArray<NSString*>* lines = [NSMutableArray array];
    [taxonomyCsv enumerateLinesUsingBlock:^(NSString* line, BOOL* stop) {
      NSString* trimmed = [line stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
      if (trimmed.length > 0) {
        [lines addObject:trimmed];
      }
    }];
    if (lines.count <= 1) {
      NSLog(@"failed to get list of taxa from %@", taxaFile);
      return nil;
    }

    NSString* headerLine = lines.firstObject;
    // Strip a UTF-8 byte order mark, if present
    if ([headerLine hasPrefix:@"\uFEFF"]) {
      headerLine = [headerLine substringFromIndex:1];
    }
    NSArray<NSString*>* headers = [headerLine componentsSeparatedByString:@","];
    NSArray<NSString*>* taxa = [lines subarrayWithRange:NSMakeRange(1, lines.count - 1)];

    self.life = [[VCPNode alloc] init];
    self.life.taxonId = @(48460);
    self.life.rank = @(100);
    self.life.name = @"Life";

    // extract nodes from taxa csv rows
    NSMutableArray* allNodes = [NSMutableArray arrayWithCapacity:taxa.count];
    // overcounting capacity but it's much faster
    NSMutableArray* allLeaves = [NSMutableArray arrayWithCapacity:taxa.count];

    for (NSString* line in taxa) {
      VCPNode* node = [[VCPNode alloc] initWithHeaders:headers line:line];
      if (node == nil) {
        NSLog(@"malformed line in %@: %@", taxaFile, line);
        return nil;
      }
      [allNodes addObject:node];
      if (node.leafId) {
        [allLeaves addObject:node];
      }
    }
    if (allLeaves.count == 0) {
      NSLog(@"no leaf taxa in %@", taxaFile);
      return nil;
    }
    self.nodes = [NSArray arrayWithArray:allNodes];
    self.leaves = [NSArray arrayWithArray:allLeaves];

    // make lookup helper dict
    NSMutableDictionary* allNodesByTaxonId = [NSMutableDictionary dictionaryWithCapacity:taxa.count];
    for (VCPNode* node in self.nodes) {
      allNodesByTaxonId[node.taxonId] = node;
    }
    if (allNodesByTaxonId.count != self.nodes.count) {
      NSLog(@"more than one taxon with the same id in %@", taxaFile);
      return nil;
    }
    if (allNodesByTaxonId[self.life.taxonId] != nil) {
      NSLog(@"taxon %@ in %@ is Life, which the file must not have", self.life.taxonId, taxaFile);
      return nil;
    }
    // Life gets scores too, so it has to be found by its id, as on Android
    allNodesByTaxonId[self.life.taxonId] = self.life;
    self.nodesByTaxonId = [NSDictionary dictionaryWithDictionary:allNodesByTaxonId];

    // build parentage
    for (VCPNode* node in self.nodes) {
      if (node.parentTaxonId) {
        VCPNode* parent = [self.nodesByTaxonId objectForKey:node.parentTaxonId];
        if (parent == nil) {
          NSLog(@"no parent of taxon %@ in %@", node.taxonId, taxaFile);
          return nil;
        }
        node.parent = parent;
        [parent addChild:node];
      } else {
        node.parent = self.life;
        [self.life addChild:node];
      }
    }

    if (![self hasValidTree]) {
      NSLog(@"the taxa in %@ do not fit together", taxaFile);
      return nil;
    }

    self.taxonomyRollupCutoff = 0.0;
  }

  return self;
}

// Predicting relies on this: the leaf ids are the indexes of the scores, every
// score belongs to one taxon without children, and every taxon is below Life.
// The same is checked on Android.
- (BOOL)hasValidTree {
  NSMutableIndexSet* leafIds = [NSMutableIndexSet indexSet];
  for (VCPNode* leaf in self.leaves) {
    [leafIds addIndex:leaf.leafId.unsignedIntegerValue];
  }
  if (leafIds.count != self.leaves.count || leafIds.lastIndex != self.leaves.count - 1) {
    return NO;
  }
  for (VCPNode* node in self.nodes) {
    BOOL isLeaf = node.leafId != nil;
    if (isLeaf != (node.children.count == 0)) {
      return NO;
    }
  }
  // Taxa that are their own ancestors are not below Life
  NSMutableArray<VCPNode*>* belowLife = [self.life.children mutableCopy];
  for (NSUInteger i = 0; i < belowLife.count; i++) {
    [belowLife addObjectsFromArray:belowLife[i].children];
  }
  return belowLife.count == self.nodes.count;
}

- (void)dealloc {
  self.life = nil;
  self.leaves = nil;
  self.nodes = nil;
  self.nodesByTaxonId = nil;
}

- (NSUInteger)leafCount {
  return self.leaves.count;
}

- (NSArray*)expectedNearbyFromClassification:(MLMultiArray*)classification {
  NSMutableArray* scores = [NSMutableArray array];
  NSMutableArray* filteredOutScores = [NSMutableArray array];

  for (VCPNode* leaf in self.leaves) {
    NSNumber* geoScore = [classification objectAtIndexedSubscript:leaf.leafId.integerValue];
    VCPPrediction* prediction = [[VCPPrediction alloc] initWithNode:leaf
                                                              score:0
                                                        visionScore:0
                                                           geoScore:VCPFloatNumber(geoScore)
                                                       geoThreshold:leaf.geoThreshold];
    // If geoScore is higher than geoThreshold it means the taxon is "expected nearby"
    if (leaf.geoThreshold) {
      if (geoScore.floatValue >= leaf.geoThreshold.floatValue) {
        [scores addObject:prediction];
      } else {
        [filteredOutScores addObject:prediction];
      }
    } else {
      [scores addObject:prediction];
    }
  }

#ifdef DEBUG
  NSLog(@"Length of scores: %lu", (unsigned long)scores.count);
  NSLog(@"Length of filteredOutScores: %lu", (unsigned long)filteredOutScores.count);
#endif

  return [NSArray arrayWithArray:scores];
}

- (float)deriveTopScoreRatioCutoff:(MLMultiArray*)classification {
  // Get a pointer to the raw data
  float* dataPointer = (float*)classification.dataPointer;
  NSUInteger count = classification.count;
  // Use vDSP to find the maximum value
  float topCombinedScore;
  vDSP_maxv(dataPointer, 1, &topCombinedScore, count);
  // define some cutoff based on a percentage of the top combined score. Taxa with
  // scores below the cutoff will be ignored when aggregating scores up the taxonomy
  float scoreRatioCutoff = 0.001;
  float cutoff = topCombinedScore * scoreRatioCutoff;
  // Set the taxonomyRollupCutoff to the cutoff
  [self setTaxonomyRollupCutoff:cutoff];
  return topCombinedScore;
}

- (NSArray*)inflateCommonAncestorFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores {
  VCPTaxonScores* scores = [self aggregateAndNormalizeScores:classification visionScores:visionScores geoScores:geoScores];
#ifdef DEBUG
  NSLog(@"Number of nodes in combinedScores: %lu", (unsigned long)scores.combined.count);
#endif
  NSMutableArray* scoresArray = [NSMutableArray array];
  for (NSNumber* taxonId in scores.combined.allKeys) {
    VCPNode* node = self.nodesByTaxonId[taxonId];
    NSNumber* combinedScore = scores.combined[taxonId];
    NSNumber* visionScore = scores.vision[taxonId];
    NSNumber* geoScore = scores.geo[taxonId];
    NSNumber* geoThreshold = scores.geoThresholds[taxonId];
    VCPPrediction* prediction = [[VCPPrediction alloc] initWithNode:node
                                                              score:combinedScore.floatValue
                                                        visionScore:visionScore.floatValue
                                                           geoScore:VCPFloatNumber(geoScore)
                                                       geoThreshold:geoThreshold];
    [scoresArray addObject:prediction];
  }
  return [NSArray arrayWithArray:scoresArray];
}

- (NSArray*)inflateTopBranchFromClassification:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores {
  VCPTaxonScores* scores = [self aggregateAndNormalizeScores:classification visionScores:visionScores geoScores:geoScores];
  return [self buildBestBranchFromScores:scores];
}

- (VCPTaxonScores*)aggregateScores:(MLMultiArray*)classification
                      visionScores:(MLMultiArray*)visionScores
                         geoScores:(MLMultiArray*)geoScores
                       currentNode:(VCPNode*)node {
  NSMutableDictionary* aggregatedCombinedScores = [NSMutableDictionary dictionary];
  NSMutableDictionary* aggregatedVisionScores = [NSMutableDictionary dictionary];
  NSMutableDictionary* aggregatedGeoScores = [NSMutableDictionary dictionary];
  NSMutableDictionary* aggregatedGeoThresholds = [NSMutableDictionary dictionary];
  bool hasGeoScores = geoScores != nil;
  if (node.children.count > 0) {
    float thisCombinedScore = 0.0f;
    float thisVisionScore = 0.0f;
    float thisGeoScore = 0.0f;
    float thisGeoThreshold = INFINITY;
    for (VCPNode* child in node.children) {
      VCPTaxonScores* childScores = [self aggregateScores:classification visionScores:visionScores geoScores:geoScores currentNode:child];
      NSNumber* childCombinedScore = childScores.combined[child.taxonId];
      // Without a score, all leaves of the child are below the cutoff or have a score of 0
      if (childCombinedScore != nil && [childCombinedScore floatValue] >= self.taxonomyRollupCutoff) {
        [aggregatedCombinedScores addEntriesFromDictionary:childScores.combined];
        thisCombinedScore += [childCombinedScore floatValue];
        [aggregatedVisionScores addEntriesFromDictionary:childScores.vision];
        thisVisionScore += [childScores.vision[child.taxonId] floatValue];
        if (hasGeoScores) {
          [aggregatedGeoScores addEntriesFromDictionary:childScores.geo];
          // Aggregated geo score is the max of descendant geo scores
          thisGeoScore = MAX(thisGeoScore, [childScores.geo[child.taxonId] floatValue]);
        }
        [aggregatedGeoThresholds addEntriesFromDictionary:childScores.geoThresholds];
        NSNumber* childGeoThreshold = childScores.geoThresholds[child.taxonId];
        if (childGeoThreshold != nil) {
          // Aggregated geo_threshold is the min of descendant geo_thresholds
          thisGeoThreshold = MIN(thisGeoThreshold, [childGeoThreshold floatValue]);
        }
      }
    }
    if (thisCombinedScore > 0) {
      aggregatedCombinedScores[node.taxonId] = @(thisCombinedScore);
      aggregatedVisionScores[node.taxonId] = @(thisVisionScore);
      if (hasGeoScores) {
        aggregatedGeoScores[node.taxonId] = @(thisGeoScore);
      } else {
        aggregatedGeoScores[node.taxonId] = nil;
      }
      if (thisGeoThreshold != INFINITY) {
        aggregatedGeoThresholds[node.taxonId] = @(thisGeoThreshold);
      } else {
        aggregatedGeoThresholds[node.taxonId] = nil;
      }
    }
  } else {
    // base case, no children
    NSAssert(node.leafId, @"node with taxonId %@ has no children but also has no leafId", node.taxonId);
    NSNumber* combinedScore = [classification objectAtIndexedSubscript:node.leafId.integerValue];
    NSNumber* visionScore = [visionScores objectAtIndexedSubscript:node.leafId.integerValue];
    NSAssert(combinedScore, @"node with leafId %@ has no score", node.leafId);

    if ([combinedScore floatValue] >= self.taxonomyRollupCutoff) {
      aggregatedCombinedScores[node.taxonId] = combinedScore;
      aggregatedVisionScores[node.taxonId] = visionScore;
      if (hasGeoScores) {
        NSNumber* geoScore = [geoScores objectAtIndexedSubscript:node.leafId.integerValue];
        aggregatedGeoScores[node.taxonId] = geoScore;
      } else {
        aggregatedGeoScores[node.taxonId] = nil;
      }
      aggregatedGeoThresholds[node.taxonId] = node.geoThreshold;
    }
  }
  return [[VCPTaxonScores alloc] initWithCombined:aggregatedCombinedScores
                                           vision:aggregatedVisionScores
                                              geo:aggregatedGeoScores
                                    geoThresholds:aggregatedGeoThresholds];
}

- (VCPTaxonScores*)aggregateAndNormalizeScores:(MLMultiArray*)classification visionScores:(MLMultiArray*)visionScores geoScores:(MLMultiArray*)geoScores {
  VCPTaxonScores* scores = [self aggregateScores:classification visionScores:visionScores geoScores:geoScores currentNode:self.life];
  NSNumber* remainingCombinedScore = scores.combined[self.life.taxonId];
  NSNumber* remainingVisionScore = scores.vision[self.life.taxonId];
  // Without Life, all remaining scores are 0
  if (remainingCombinedScore == nil) {
    return scores;
  }
  // Re-normalize with the sum of all remaining leaf scores, which is the score of Life.
  // Not with 1 - the sum of the excluded ones: the scores add up to 1 only roughly, and
  // when little is left the rounding error is as large as the result.
  NSMutableDictionary* normalizedCombinedScores = [NSMutableDictionary dictionaryWithCapacity:scores.combined.count];
  for (NSNumber* taxonId in scores.combined.allKeys) {
    NSNumber* score = scores.combined[taxonId];
    normalizedCombinedScores[taxonId] = @(score.floatValue / remainingCombinedScore.floatValue);
  }
  NSMutableDictionary* normalizedVisionScores = [NSMutableDictionary dictionaryWithCapacity:scores.vision.count];
  for (NSNumber* taxonId in scores.vision.allKeys) {
    NSNumber* score = scores.vision[taxonId];
    normalizedVisionScores[taxonId] = @(score.floatValue / remainingVisionScore.floatValue);
  }

  return [[VCPTaxonScores alloc] initWithCombined:normalizedCombinedScores vision:normalizedVisionScores geo:scores.geo geoThresholds:scores.geoThresholds];
}

- (NSArray*)buildBestBranchFromScores:(VCPTaxonScores*)scores {
  NSMutableArray* bestBranch = [NSMutableArray array];

#ifdef DEBUG
  NSLog(@"Number of nodes in combinedScores: %lu", (unsigned long)scores.combined.count);
#endif

  // start from life
  VCPNode* currentNode = self.life;
  NSNumber* lifeCombinedScore = scores.combined[currentNode.taxonId];
  // Every leaf is below the cutoff
  if (lifeCombinedScore == nil) {
    return @[];
  }
  NSNumber* lifeVisionScore = scores.vision[currentNode.taxonId];
  NSNumber* lifeGeoScore = scores.geo[currentNode.taxonId];
  NSNumber* lifeGeoThreshold = scores.geoThresholds[currentNode.taxonId];
  VCPPrediction* lifePrediction = [[VCPPrediction alloc] initWithNode:currentNode
                                                                score:lifeCombinedScore.floatValue
                                                          visionScore:lifeVisionScore.floatValue
                                                             geoScore:VCPFloatNumber(lifeGeoScore)
                                                         geoThreshold:lifeGeoThreshold];
  [bestBranch addObject:lifePrediction];

  NSArray* currentNodeChildren = currentNode.children;
  // loop while the last current node (the previous best child node) has more children
  while (currentNodeChildren.count > 0) {
    // find the best child of the current node
    VCPNode* bestChild = nil;
    float bestChildScore = -1;
    for (VCPNode* child in currentNodeChildren) {
      float childScore = [scores.combined[child.taxonId] floatValue];
      if (childScore > bestChildScore) {
        bestChildScore = childScore;
        bestChild = child;
      }
    }

    if (bestChild) {
      NSNumber* bestChildVisionScore = scores.vision[bestChild.taxonId];
      NSNumber* bestChildGeoScore = scores.geo[bestChild.taxonId];
      NSNumber* bestChildGeoThreshold = scores.geoThresholds[bestChild.taxonId];
      VCPPrediction* bestChildPrediction = [[VCPPrediction alloc] initWithNode:bestChild
                                                                         score:bestChildScore
                                                                   visionScore:bestChildVisionScore.floatValue
                                                                      geoScore:VCPFloatNumber(bestChildGeoScore)
                                                                  geoThreshold:bestChildGeoThreshold];
      [bestBranch addObject:bestChildPrediction];
    }

    currentNode = bestChild;
    currentNodeChildren = currentNode.children;
  }

  return [NSArray arrayWithArray:bestBranch];
}

@end
