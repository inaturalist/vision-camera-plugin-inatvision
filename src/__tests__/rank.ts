import { mapLevelToRank } from '../specs/Rank';

describe('mapLevelToRank', () => {
  it('maps every rank level of the iNaturalist taxonomy to its rank', () => {
    expect(mapLevelToRank).toEqual({
      100: 'stateofmatter',
      70: 'kingdom',
      67: 'subkingdom',
      60: 'phylum',
      57: 'subphylum',
      53: 'superclass',
      50: 'class',
      47: 'subclass',
      45: 'infraclass',
      43: 'superorder',
      40: 'order',
      37: 'suborder',
      35: 'infraorder',
      34.5: 'parvorder',
      34: 'zoosection',
      33.5: 'zoosubsection',
      33: 'superfamily',
      32: 'epifamily',
      30: 'family',
      27: 'subfamily',
      26: 'supertribe',
      25: 'tribe',
      24: 'subtribe',
      20: 'genus',
      15: 'subgenus',
      13: 'section',
      12: 'subsection',
      10: 'species',
      5: 'subspecies',
    });
    expect(Object.keys(mapLevelToRank)).toHaveLength(29);
  });
});
