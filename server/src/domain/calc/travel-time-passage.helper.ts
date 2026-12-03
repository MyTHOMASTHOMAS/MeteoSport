/**
 * Cumul des plages d'entrée–sortie et signalements coucher / minuit pour
 * `travel-time.engine` (`SPEC-CALC-01` AC-4, cas limite 6, `ADR-008`).
 *
 * @pendingAudit Sous-module extrait de `travel-time.engine.ts` (SRV-DOM-033)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à rattacher
 * à l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import {
  ajouterDuree,
  estMemeJour,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

import type {
  PassageTroncon,
  ResultatHeuresPassage,
  SensParcours,
  TronconCalcul,
} from "./calculation-context.types.js";

/** Décalage fixe de La Réunion (pas d'heure d'été). */
const OFFSET_REUNION = "+04:00";

/**
 * Parse un instant ISO ou `Date` fourni en entrée.
 *
 * @param valeur - Instant injecté.
 * @param nom - Nom pour le message d'erreur.
 * @returns Instant absolu.
 * @throws {RangeError} Si la valeur est absente ou invalide.
 */
export function parserInstant(
  valeur: string | Readonly<Date> | undefined,
  nom: string,
): Date {
  if (valeur === undefined || valeur === null || valeur === "") {
    throw new RangeError(`${nom} : instant attendu`);
  }
  const date =
    valeur instanceof Date ? new Date(valeur.getTime()) : new Date(valeur);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`${nom} : instant invalide`);
  }
  return date;
}

/**
 * Formate un instant en ISO 8601 avec l'offset Réunion `+04:00`.
 *
 * @param instant - Instant absolu.
 * @returns Chaîne `AAAA-MM-JJTHH:MM:SS+04:00`.
 */
export function formaterIsoReunion(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  const p = (n: number, l = 2): string => String(n).padStart(l, "0");
  return `${p(c.annee, 4)}-${p(c.mois)}-${p(c.jour)}T${p(c.heure)}:${p(c.minute)}:${p(c.seconde)}${OFFSET_REUNION}`;
}

/**
 * Sens d'un tronçon, défaut `aller`.
 *
 * @param troncon - Tronçon du contexte.
 * @returns Sens retenu.
 */
function sensTroncon(troncon: Readonly<TronconCalcul>): SensParcours {
  return troncon.sens === "retour" ? "retour" : "aller";
}

/**
 * Cumule les heures de passage à partir de durées déjà estimées.
 *
 * @param args - Départ, coucher du soleil et tronçons ordonnés.
 * @returns Plages, durée totale et signalements.
 * @throws {RangeError} Si un temps estimé manque ou est invalide.
 */
export function cumulerPassages(args: {
  readonly heureDepart: string;
  readonly coucherSoleil: string | undefined;
  readonly troncons: readonly TronconCalcul[];
}): ResultatHeuresPassage {
  const depart = parserInstant(args.heureDepart, "heureDepart");
  let curseur = depart;
  const passages: PassageTroncon[] = [];
  let dureeTotale = 0;

  for (const troncon of args.troncons) {
    const duree = troncon.tempsEstimeMinutes;
    if (typeof duree !== "number" || !Number.isFinite(duree) || duree < 0) {
      throw new RangeError(
        `tempsEstimeMinutes manquant ou invalide pour ${troncon.identifiant}`,
      );
    }
    const entree = curseur;
    const sortie = ajouterDuree(entree, duree);
    passages.push(
      Object.freeze({
        identifiant: troncon.identifiant,
        sens: sensTroncon(troncon),
        entree: formaterIsoReunion(entree),
        sortie: formaterIsoReunion(sortie),
        dureeMinutes: duree,
      }),
    );
    dureeTotale += duree;
    curseur = sortie;
  }

  const heureArrivee = formaterIsoReunion(curseur);
  const coucher =
    args.coucherSoleil === undefined
      ? null
      : parserInstant(args.coucherSoleil, "coucherSoleil");
  const apresCoucherSoleil =
    coucher !== null && curseur.getTime() > coucher.getTime();
  const apresMinuit = !estMemeJour(depart, curseur);

  return Object.freeze({
    passages: Object.freeze(passages),
    dureeTotaleMinutes: dureeTotale,
    heureArrivee,
    apresCoucherSoleil,
    apresMinuit,
    avertissements: Object.freeze(
      [
        ...(apresCoucherSoleil
          ? (["arrivée après le coucher du soleil"] as const)
          : []),
        ...(apresMinuit ? (["arrivée après minuit"] as const) : []),
      ].slice(),
    ),
    trace: Object.freeze({
      dureeTotaleMinutes: dureeTotale,
      apresCoucherSoleil,
      apresMinuit,
    }),
  });
}
