// The five built-in courses in curriculum order. Kept in its own module so the registry and the localization
// catalogue share one list.
import type { Track } from '../types';
import { mathTrack } from './math';
import { physicsTrack } from './physics';
import { atplTrack, cplTrack, pplTrack } from './pathways';

export const BASE_TRACKS: Track[] = [mathTrack, physicsTrack, pplTrack, cplTrack, atplTrack];
