/** Creative settings. VARIANT is set at build time (vite define) so each A/B build is a separate file. */
declare const __VARIANT__: string;
export const VARIANT: 'A' | 'B' = __VARIANT__ === 'B' ? 'B' : 'A';

export const COLS = 7;
export const ROWS = 8;
export const COLORS = 5;
export const GEM_KEYS = ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst'];
export const GEM_TINT = [0xff4d6d, 0x3d8bff, 0x2ecc71, 0xffc233, 0xb45cff];

export interface Level {
  rows: string[];           // starting board, top row first (digits = colors)
  tutorial: [number, number, number, number];   // scripted first swap shown by the hand: x1,y1,x2,y2
  goalColor: number;
  goalCount: number;
  moves: number;
  cta: string;              // call-to-action label
  ctaColor: number;
  hook: string;             // opening line under the title
}

/** A: teaches the line gem (4 in a row). B: big-win hook, the first swap makes a rainbow gem. */
export const LEVELS: Record<'A' | 'B', Level> = {
  A: {
    rows: ['1123013', '2031224', '1441321', '0010311', '3401412', '0010440', '1302024', '1041401'],
    tutorial: [2, 5, 2, 6], goalColor: 0, goalCount: 18, moves: 10,
    cta: 'PLAY NOW', ctaColor: 0x2bd46b, hook: 'Match 4 to make a blast gem!',
  },
  B: {
    rows: ['1314312', '1040023', '0421404', '1302242', '0010024', '1412142', '1200310', '2010311'],
    tutorial: [2, 3, 2, 4], goalColor: 0, goalCount: 24, moves: 8,
    cta: 'INSTALL FREE', ctaColor: 0xff8a1f, hook: 'Match 5 for a rainbow gem!',
  },
};
export const LEVEL = LEVELS[VARIANT];

/** Seconds after the first touch before the end card is forced (keeps the ad short). */
export const MAX_PLAY_SECONDS = 45;
/** Seconds without input before the hint hand comes back. */
export const HINT_AFTER = 4;
