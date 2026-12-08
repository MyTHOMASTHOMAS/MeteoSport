/**
 * @pendingAudit Découpe de `fidelity-check-tokens.helper.ts` (`SPEC-ARCH-07`) :
 * normalisation et extraction des nombres, heures et dates pour le contrôle
 * de fidélité (`ADR-009` point 9, `SPEC-CALC-07` AC-4).
 *
 * @packageDocumentation
 */

/**
 * Extrait les nombres d'un texte (hors heures HH:mm déjà gérées à part).
 *
 * @param texte - Texte source.
 * @returns Nombres normalisés.
 */
export function extraireNombresTexte(texte: string): readonly number[] {
  const sansHeures = texte.replace(/\b\d{1,2}[:hH]\s?\d{2}\b/gu, ' ');
  const sansDates = sansHeures.replace(/\b\d{4}-\d{2}-\d{2}\b/gu, ' ');
  const trouves: number[] = [];
  const motif = /\d+(?:[.,]\d+)?/gu;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(sansDates)) !== null) {
    const brut = m[0] ?? '';
    const n = Number.parseFloat(brut.replace(',', '.'));
    if (Number.isFinite(n)) {
      trouves.push(normaliserNombre(n));
    }
  }
  return trouves;
}

/**
 * Extrait les heures normalisées d'un texte.
 *
 * @param texte - Texte source.
 * @returns Heures `HH:mm`.
 */
export function extraireHeuresTexte(texte: string): readonly string[] {
  const sorties: string[] = [];
  const motif = /\b(\d{1,2})[:hH]\s?(\d{2})\b/gu;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(texte)) !== null) {
    const h = m[1];
    const min = m[2];
    if (h === undefined || min === undefined) continue;
    const normalise = normaliserHeure(`${h}:${min}`);
    if (normalise !== null) sorties.push(normalise);
  }
  return sorties;
}

/**
 * Extrait les dates ISO jour d'un texte.
 *
 * @param texte - Texte source.
 * @returns Dates `YYYY-MM-DD`.
 */
export function extraireDatesTexte(texte: string): readonly string[] {
  const sorties: string[] = [];
  const motif = /\b(\d{4}-\d{2}-\d{2})\b/gu;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(texte)) !== null) {
    const d = m[1];
    if (typeof d === 'string') sorties.push(d);
  }
  return sorties;
}

/**
 * Normalise un nombre pour la comparaison texte ↔ faits.
 *
 * @param n - Nombre.
 * @returns Valeur arrondie à 1e-6 près pour comparer.
 */
export function normaliserNombre(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/**
 * Normalise une heure écrite (`9h05`, `09:05`…) au format `HH:mm`.
 *
 * @param brut - Chaîne candidate heure.
 * @returns `HH:mm` ou `null`.
 */
export function normaliserHeure(brut: string): string | null {
  const m = /^(\d{1,2})[:hH]\s?(\d{2})$/u.exec(brut.trim());
  if (m === null) {
    return null;
  }
  const h = Number.parseInt(m[1] ?? '', 10);
  const min = Number.parseInt(m[2] ?? '', 10);
  if (!Number.isFinite(h) || !Number.isFinite(min)) {
    return null;
  }
  if (h > 23 || min > 59) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * Reconnaît une date ISO jour (`AAAA-MM-JJ`).
 *
 * @param brut - Chaîne candidate date.
 * @returns Date ISO ou `null`.
 */
export function normaliserDate(brut: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})$/u.exec(brut.trim());
  return m?.[1] ?? null;
}
