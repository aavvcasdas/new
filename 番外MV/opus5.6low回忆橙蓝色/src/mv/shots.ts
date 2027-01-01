import type { Shot } from './engine';
import { SHOTS_A } from './shotsA';
import { SHOTS_B } from './shotsB';
export const SHOTS: Shot[] = [...SHOTS_A, ...SHOTS_B];
