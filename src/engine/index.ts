// Recommendation engine (milestone M1). Pure module: no UI or network imports.
export const ENGINE_VERSION = '0.1.0';

export * from './types';
export { parseCamelot, keyRelationship, isKeyAllowed, relationshipLabel } from './camelot';
export type { CamelotKey } from './camelot';
export { effectiveBpmDistance, bpmScore } from './bpm';
export type { BpmMatch } from './bpm';
export { isEnergyInRange, energyScore } from './energy';
export { splitGenres, formatGenres, separateUmbrellas, matchGenres, displayGenres, sharedLabels } from './genres';
export { recommend, DEFAULT_PATHWAYS, DEFAULT_SCORING } from './recommend';
export type { RecommendOptions } from './recommend';
