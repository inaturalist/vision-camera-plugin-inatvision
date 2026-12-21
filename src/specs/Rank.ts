/**
 * The ranks of the iNaturalist taxonomy and their rank levels.
 */
const RANK_LEVELS = {
  stateofmatter: 100,
  kingdom: 70,
  subkingdom: 67,
  phylum: 60,
  subphylum: 57,
  superclass: 53,
  class: 50,
  subclass: 47,
  infraclass: 45,
  superorder: 43,
  order: 40,
  suborder: 37,
  infraorder: 35,
  parvorder: 34.5,
  zoosection: 34,
  zoosubsection: 33.5,
  superfamily: 33,
  epifamily: 32,
  family: 30,
  subfamily: 27,
  supertribe: 26,
  tribe: 25,
  subtribe: 24,
  genus: 20,
  subgenus: 15,
  section: 13,
  subsection: 12,
  species: 10,
  subspecies: 5,
} as const;

export type RANK = keyof typeof RANK_LEVELS;

export type RANK_LEVEL = (typeof RANK_LEVELS)[RANK];

export const mapLevelToRank = Object.fromEntries(
  Object.entries(RANK_LEVELS).map(([rank, level]) => [level, rank]),
) as Record<RANK_LEVEL, RANK>;
