/**
 * The workspace's visual editions — the palettes Settings → Appearance
 * switches between. Each edition repaints the app through `.app.edition-*`
 * CSS variables; Tangent (the default) is the `:root` skin in tangent.css.
 * Ghost is the exception: it is a full dark theme of its own, so it
 * forces the dark palette regardless of the light/dark mode setting.
 */

export type Edition =
  | 'tangent'
  | 'ghost'
  | 'dedsec'
  | 'florence'
  | 'edo'
  | 'frontier'
  | 'meridian';

export type EditionMeta = {
  /** Short name on the settings card. */
  label: string;
  /** One-line description under the name. */
  note: string;
  /** Paper / ink / accent — the swatch bands on the card. */
  swatch: [string, string, string];
};

/** Display order: newest first, Tangent leads as the default. */
export const EDITION_ORDER: Edition[] = [
  'tangent',
  'ghost',
  'dedsec',
  'florence',
  'edo',
  'frontier',
  'meridian',
];

export const EDITIONS: Record<Edition, EditionMeta> = {
  tangent: {
    label: 'Tangent',
    note: 'Warm paper · coral',
    swatch: ['#fbfaf7', '#25241f', '#ff5e3a'],
  },
  ghost: {
    label: 'Ghost',
    note: 'Full dark · zinc',
    swatch: ['#0a0a0c', '#ececee', '#818cf8'],
  },
  dedsec: {
    label: 'DedSec',
    note: 'Hacker green · black',
    swatch: ['#050807', '#b6ffd9', '#22e07a'],
  },
  florence: {
    label: 'Firenze',
    note: 'Parchment · crimson',
    swatch: ['#e7e2d7', '#1b1d1a', '#b3262d'],
  },
  edo: {
    label: 'Edo',
    note: 'Lilac washi · plum',
    swatch: ['#e4e2e8', '#221f33', '#8e2a63'],
  },
  frontier: {
    label: 'Frontier',
    note: 'Cool navy · crimson',
    swatch: ['#e4eae8', '#172e3b', '#a52028'],
  },
  meridian: {
    label: 'Meridian',
    note: 'Olive paper · teal',
    swatch: ['#e3e5dd', '#182019', '#0e6b5f'],
  },
};

/** Reads a persisted edition safely; anything unknown falls back to Tangent. */
export function readEdition(value: string | null): Edition {
  return EDITION_ORDER.includes(value as Edition)
    ? (value as Edition)
    : 'tangent';
}

/** Ghost and DedSec are dark-only editions: force the dark palette. */
export const forcesDark = (edition: Edition): boolean =>
  edition === 'ghost' || edition === 'dedsec';
