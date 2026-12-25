// Shared types for the recommendation engine.
// Field names on Track match the columns of data/catalog.csv, except that the
// `genre` and `genre_family` cells (which can hold several values, such as
// "EDM, Tech House") become the lists `genres` and `genre_families`.

export interface Track {
  id: string;
  title: string;
  artist: string;
  version: string;
  bpm: number;
  /** True if the track can be mixed at half or double its tempo. */
  bpm_half_double_ok: boolean;
  /** Camelot code, 1A to 12B. */
  key_camelot: string;
  /** Length in seconds, or null if not recorded. */
  duration_sec: number | null;
  /**
   * Specific genre labels, e.g. ["Tech House"]. Used for genre matching.
   * May be empty when a track only has umbrella genres.
   */
  genres: string[];
  /**
   * Broad labels such as "EDM" or "Throwback" (listed in config/genre-families.json).
   * Shown after the specific genres, and used for matching only when a track has no specific genre.
   */
  umbrella_genres: string[];
  /** Coarser groupings used by the genre-switch pathway, one or more. Never empty. */
  genre_families: string[];
  /** 1 to 5, the rekordbox star rating. Rated within the track's genre, so only comparable between tracks that share one. */
  energy: number;
  /** Has prominent vocals, or null if not recorded. Informational only: no pathway requires it. */
  vocal: boolean | null;
  /** 1 to 5, how recognizable the track is to a general crowd, or null if not rated yet. */
  familiarity: number | null;
  verified: boolean;
  source: string;
  notes?: string;
}

export type PathwayId =
  | 'energy_up'
  | 'maintain_pace'
  | 'pull_back'
  | 'singalong'
  | 'genre_switch'
  /** The default ranking shown before the DJ picks a direction. Not a button. */
  | 'best_next';

/**
 * How a pathway treats genre:
 * - same_genre: candidate shares at least one genre with the current track.
 * - same_family: candidate shares at least one genre family with the current track.
 * - different_family: candidate shares no genre family with the current track.
 * - any: every genre passes; genre closeness is scored instead (Best next).
 */
export type GenreRule = 'same_genre' | 'same_family' | 'different_family' | 'any';

export interface EnergyRule {
  /** Lowest allowed energy change (candidate minus current). */
  min: number;
  /** Highest allowed energy change. */
  max: number;
  /** The energy change this pathway likes best. Must sit between min and max. */
  target: number;
}

export interface PathwayConfig {
  label: string;
  genreRule: GenreRule;
  /**
   * Allowed energy change. Applied only to candidates that share a genre with the
   * current track. Left out for genre switch, where no candidate does.
   */
  energy?: EnergyRule;
  bpmTolerance: number;
  allowHalfDouble: boolean;
  /** Candidate must have at least this familiarity. Tracks with no familiarity rating are left out. */
  minFamiliarity?: number;
}

export type PathwayConfigs = Record<PathwayId, PathwayConfig>;

export type KeyStrictness = 'strict' | 'relaxed';

export type KeyRelationship =
  | 'same'
  | 'adjacent'
  | 'relative'
  | 'energy_boost'
  | 'diagonal'
  | 'other';

export interface Weights {
  key: number;
  bpm: number;
  energy: number;
  path: number;
}

export interface ScoringConfig {
  weights: Weights;
  keyScores: Record<KeyRelationship, number>;
  keyStrictness: KeyStrictness;
  /** Energy score given to a change at the edge of the allowed range (target scores 1). */
  energyEdgeScore: number;
  /** Energy score given when two tracks share no genre, so their stars cannot be compared. */
  energyNotComparableScore: number;
  maxResults: number;
}

/** What the DJ can change in settings. Anything left out falls back to the config files. */
export interface EngineSettings {
  keyStrictness?: KeyStrictness;
  weights?: Partial<Weights>;
  bpmToleranceOverrides?: Partial<Record<PathwayId, number>>;
  maxResults?: number;
}

export type TempoMode = 'normal' | 'half' | 'double';

export interface Deltas {
  /** Candidate BPM minus current BPM, as listed. */
  bpm: number;
  /** BPM gap after half/double-time matching (always 0 or more). */
  bpmEffective: number;
  /** How the candidate is played against the current track. */
  tempoMode: TempoMode;
  /** Candidate energy minus current energy, or null if the two tracks share no genre. */
  energy: number | null;
  keyRelationship: KeyRelationship;
}

export interface ScoreParts {
  key: number;
  bpm: number;
  energy: number;
  path: number;
}

export interface Recommendation {
  track: Track;
  score: number;
  parts: ScoreParts;
  reasons: string[];
  deltas: Deltas;
}

export interface SessionState {
  current: Track | null;
  history: Track[];
}

/** One step of the filter funnel, used to explain empty or short results. */
export interface FilterStage {
  stage: 'genre' | 'energy' | 'singalong' | 'bpm' | 'key';
  /** Candidates still standing after this filter. */
  remaining: number;
}

export interface RecommendationResult {
  pathway: PathwayId;
  recommendations: Recommendation[];
  /** Filled when fewer than maxResults options were found. Names the filter that removed the most. */
  hint?: string;
  funnel: FilterStage[];
}
