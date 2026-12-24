// Runs VCPTaxonomy on score arrays from a file and prints what the app would
// hand to JavaScript. src/__tests__/helpers/taxonomyDrivers.js describes the
// file formats.
//
// Usage: VCPTaxonomyDriver taxonomy.csv cases.txt [taxonomy.csv cases.txt ...]

@import Foundation;
@import CoreML;

#import "VCPPrediction.h"
#import "VCPTaxonomy.h"

static MLMultiArray* parseFloats(NSString* line) {
  if ([line isEqualToString:@"-"]) {
    return nil;
  }
  NSArray<NSString*>* parts = [line componentsSeparatedByString:@" "];
  NSError* error = nil;
  MLMultiArray* values = [[MLMultiArray alloc] initWithShape:@[ @(parts.count) ] dataType:MLMultiArrayDataTypeFloat32 error:&error];
  if (values == nil) {
    fprintf(stderr, "could not create a multi array: %s\n", error.localizedDescription.UTF8String);
    exit(1);
  }
  float* data = (float*)values.dataPointer;
  for (NSUInteger i = 0; i < parts.count; i++) {
    data[i] = parts[i].floatValue;
  }
  return values;
}

static NSString* formatValue(id value) {
  if (value == [NSNull null]) {
    return @"null";
  }
  if ([value isKindOfClass:[NSNumber class]]) {
    return [NSString stringWithFormat:@"%.17g", [value doubleValue]];
  }
  return [value description];
}

// One line per prediction: key=value pairs separated by tabs, the name last
static void appendPrediction(NSMutableString* out, NSDictionary* dict) {
  [out appendString:@"prediction"];
  for (NSString* key in @[ @"taxon_id", @"rank_level", @"rank", @"leaf_id", @"score", @"vision_score", @"geo_score", @"geo_threshold" ]) {
    if (dict[key] != nil) {
      [out appendFormat:@"\t%@=%@", key, formatValue(dict[key])];
    }
  }
  if (dict[@"ancestor_ids"] != nil) {
    [out appendFormat:@"\tancestor_ids=%@", [dict[@"ancestor_ids"] componentsJoinedByString:@","]];
  }
  if (dict[@"name"] != nil) {
    [out appendFormat:@"\tname=%@", dict[@"name"]];
  }
  [out appendString:@"\n"];
}

int main(int argc, const char* argv[]) {
  @autoreleasepool {
    if (argc < 3 || argc % 2 != 1) {
      fprintf(stderr, "usage: VCPTaxonomyDriver taxonomy.csv cases.txt [taxonomy.csv cases.txt ...]\n");
      return 1;
    }
    NSMutableString* out = [NSMutableString string];
    for (int arg = 1; arg + 1 < argc; arg += 2) {
      // One taxonomy for all cases of a file, like one classifier for many frames
      VCPTaxonomy* taxonomy = [[VCPTaxonomy alloc] initWithTaxonomyFile:@(argv[arg])];
      if (taxonomy == nil) {
        [out appendString:@"rejected\n"];
        continue;
      }
      [out appendString:@"taxonomy\n"];

      NSString* casesFile = [NSString stringWithContentsOfFile:@(argv[arg + 1]) encoding:NSUTF8StringEncoding error:nil];
      NSArray<NSString*>* lines = [casesFile componentsSeparatedByString:@"\n"];
      for (NSUInteger i = 0; i + 3 < lines.count; i += 4) {
        NSArray<NSString*>* header = [lines[i] componentsSeparatedByString:@" "];
        NSString* caseId = header[1];
        NSString* mode = header[2];
        NSNumber* cutoff = [header[3] isEqualToString:@"-"] ? nil : @(header[3].doubleValue);
        MLMultiArray* combined = parseFloats(lines[i + 1]);
        MLMultiArray* vision = parseFloats(lines[i + 2]);
        MLMultiArray* geo = parseFloats(lines[i + 3]);

        [out appendFormat:@"case\t%@\n", caseId];
        NSArray* predictions;
        if ([mode isEqualToString:@"nearby"]) {
          predictions = [taxonomy expectedNearbyFromClassification:geo];
        } else {
          // The same calls as in VisionCameraPluginInatVision.m
          float top = [taxonomy deriveTopScoreRatioCutoff:combined];
          if (cutoff) {
            [taxonomy setTaxonomyRollupCutoff:cutoff.floatValue];
          }
          if ([mode isEqualToString:@"ancestor"]) {
            predictions = [taxonomy inflateCommonAncestorFromClassification:combined visionScores:vision geoScores:geo];
          } else {
            predictions = [taxonomy inflateTopBranchFromClassification:combined visionScores:vision geoScores:geo];
          }
          [out appendFormat:@"top\t%.17g\n", (double)top];
        }
        for (VCPPrediction* prediction in predictions) {
          appendPrediction(out, [prediction asDict]);
        }
        [out appendString:@"end\n"];
      }
    }
    fputs(out.UTF8String, stdout);
  }
  return 0;
}
