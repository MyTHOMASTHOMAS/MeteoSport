/**
 * @pendingAudit Tableaux de termes périodiques Meeus (ch. 47) extraits de
 * `solunar-astronomy.helper.ts` pour tenir SPEC-ARCH-07.
 *
 * Chaque terme : `[D, M, Mp, F, amplitude_microdeg]`.
 *
 * @packageDocumentation
 */

/** Terme périodique lunaire `[D, M, M′, F, amplitude]`. */
export type TermeLunaire = readonly [number, number, number, number, number];

/**
 * Principaux termes de longitude lunaire (Meeus table 47.A, extrait).
 */
export const TERMES_LONGITUDE_LUNE: readonly TermeLunaire[] = Object.freeze([
  Object.freeze([0, 0, 1, 0, 6_288_774] as const),
  Object.freeze([2, 0, -1, 0, 1_274_027] as const),
  Object.freeze([2, 0, 0, 0, 658_314] as const),
  Object.freeze([0, 0, 2, 0, 213_618] as const),
  Object.freeze([0, 1, 0, 0, -185_116] as const),
  Object.freeze([0, 0, 0, 2, -114_332] as const),
  Object.freeze([2, 0, -2, 0, 58_793] as const),
  Object.freeze([2, -1, -1, 0, 57_066] as const),
  Object.freeze([2, 0, 1, 0, 53_322] as const),
  Object.freeze([2, -1, 0, 0, 45_758] as const),
  Object.freeze([0, 1, -1, 0, -40_923] as const),
  Object.freeze([1, 0, 0, 0, -34_720] as const),
  Object.freeze([0, 1, 1, 0, -30_383] as const),
  Object.freeze([2, 0, 0, -2, 15_327] as const),
  Object.freeze([0, 0, 1, 2, -12_528] as const),
  Object.freeze([0, 0, 1, -2, 10_980] as const),
  Object.freeze([4, 0, -1, 0, 10_679] as const),
  Object.freeze([0, 0, 3, 0, 10_043] as const),
  Object.freeze([4, 0, -2, 0, 8_540] as const),
  Object.freeze([2, 1, -1, 0, -7_888] as const),
]);

/**
 * Principaux termes de latitude lunaire (Meeus table 47.B, extrait).
 */
export const TERMES_LATITUDE_LUNE: readonly TermeLunaire[] = Object.freeze([
  Object.freeze([0, 0, 0, 1, 5_128_122] as const),
  Object.freeze([0, 0, 1, 1, 280_602] as const),
  Object.freeze([0, 0, 1, -1, 277_693] as const),
  Object.freeze([2, 0, 0, -1, 173_237] as const),
  Object.freeze([2, 0, -1, 1, 55_413] as const),
  Object.freeze([2, 0, -1, -1, 46_271] as const),
  Object.freeze([2, 0, 0, 1, 32_573] as const),
  Object.freeze([0, 0, 2, 1, 17_198] as const),
  Object.freeze([2, 0, 1, -1, 9_266] as const),
  Object.freeze([0, 0, 2, -1, 8_822] as const),
  Object.freeze([2, -1, 0, -1, 8_216] as const),
  Object.freeze([2, 0, -2, -1, 4_324] as const),
  Object.freeze([2, 0, 1, 1, 4_201] as const),
  Object.freeze([2, 1, 0, -1, -3_359] as const),
  Object.freeze([2, -1, -1, 1, 2_463] as const),
  Object.freeze([2, -1, 0, 1, 2_211] as const),
  Object.freeze([2, -1, -1, -1, 2_065] as const),
  Object.freeze([0, 1, -1, -1, -1_870] as const),
  Object.freeze([4, 0, -1, -1, 1_828] as const),
  Object.freeze([0, 1, 0, 1, -1_794] as const),
]);
