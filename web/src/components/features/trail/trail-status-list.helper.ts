/**
 * @pendingAudit Sous-module d'aide pure extrait de `trail-status-list.tsx` pour respecter le plafond de 300 lignes et la profondeur <= 3 (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import { LABELS_ETAT_SENTIER } from "../../../constants/labels.constants.js";

/** Représentation normalisée de l'état d'un sentier pour l'affichage. */
export interface SentierEtatNormalise {
  readonly id: string;
  readonly nom: string;
  readonly cotation: string | null;
  readonly etatCode: string;
  readonly libelleEtat: string;
  readonly dateIso: string | null;
  readonly forcageEtat: string | null;
  readonly forcageDepuis: string | null;
  readonly textesAlertes: readonly string[];
  readonly textesMessages: readonly string[];
}

function lireChaine(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

/**
 * Formate un instant ISO au fuseau de La Réunion (`JJ/MM/AAAA à HHhMM`).
 *
 * @param iso - Date ISO ou `null`.
 * @returns Date et heure formatées ou `null`.
 */
export function formaterDateReunion(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const c = versFuseauReunion(date);
  const j = String(c.jour).padStart(2, "0");
  const m = String(c.mois).padStart(2, "0");
  const h = String(c.heure).padStart(2, "0");
  const min = String(c.minute).padStart(2, "0");
  return `${j}/${m}/${c.annee} à ${h}h${min}`;
}

function extraireMessagesObjets(liste: unknown): readonly string[] {
  if (!Array.isArray(liste)) {
    return [];
  }
  const resultats: string[] = [];
  for (const item of liste) {
    if (typeof item === "string" && item.trim().length > 0) {
      resultats.push(item.trim());
      continue;
    }
    if (item && typeof item === "object") {
      const obj = item as Readonly<Record<string, unknown>>;
      const msg =
        lireChaine(obj.contenu) ??
        lireChaine(obj.message) ??
        lireChaine(obj.titre);
      if (msg) {
        resultats.push(msg);
      }
    }
  }
  return resultats;
}

function extraireReglesDeclenchees(liste: unknown): readonly string[] {
  if (!Array.isArray(liste)) {
    return [];
  }
  const resultats: string[] = [];
  for (const r of liste) {
    if (!r || typeof r !== "object") {
      continue;
    }
    const regle = r as Readonly<Record<string, unknown>>;
    const lib = lireChaine(regle.libelle) ?? lireChaine(regle.code);
    if (!lib) {
      continue;
    }
    const sens = lireChaine(regle.sens);
    const heure = formaterDateReunion(lireChaine(regle.heurePassage));
    resultats.push(
      [lib, sens, heure ? `à ${heure}` : null].filter(Boolean).join(" — "),
    );
  }
  return resultats;
}

function extraireReglesNonEvaluables(
  liste: unknown,
  nomSentier: string,
): readonly string[] {
  if (!Array.isArray(liste)) {
    return [];
  }
  const resultats: string[] = [];
  for (const r of liste) {
    if (!r || typeof r !== "object") {
      continue;
    }
    const regle = r as Readonly<Record<string, unknown>>;
    const lib = lireChaine(regle.libelle) ?? lireChaine(regle.code);
    if (lib) {
      resultats.push(
        `${nomSentier} — ${lib} non évaluable ; vérifiez l'état avant de partir`,
      );
    }
  }
  return resultats;
}

function normaliserDepuisCanonique(
  obj: Readonly<Record<string, unknown>>,
  etatObj: Readonly<Record<string, unknown>>,
  idx: number,
): SentierEtatNormalise {
  const id = lireChaine(obj.id) ?? `sentier-${idx + 1}`;
  const nom = lireChaine(obj.nom) ?? id;
  const etatCode = lireChaine(etatObj.etat) ?? "inconnu";
  const libelleEtat =
    lireChaine(etatObj.libelle) ??
    LABELS_ETAT_SENTIER[etatCode as keyof typeof LABELS_ETAT_SENTIER] ??
    etatCode;
  // Contrat : `etat.miseAJour` (`schemaEtatSentierAffiche`).
  const brutDate = etatObj.miseAJour ?? etatObj.dateDonnee;
  const dateDonnee =
    brutDate && typeof brutDate === "object"
      ? (brutDate as Readonly<Record<string, unknown>>)
      : null;
  const dateIso = dateDonnee ? lireChaine(dateDonnee.date) : null;

  const forcage =
    etatObj.forcage && typeof etatObj.forcage === "object"
      ? (etatObj.forcage as Readonly<Record<string, unknown>>)
      : null;

  const textesAlertes: string[] = [
    ...extraireMessagesObjets(obj.alertes),
    ...extraireReglesDeclenchees(etatObj.reglesDeclenchees),
  ];
  const alerteEtat = lireChaine(etatObj.alerte);
  if (alerteEtat) {
    textesAlertes.push(alerteEtat);
  }

  const textesMessages: string[] = [
    ...extraireReglesNonEvaluables(etatObj.reglesNonEvaluables, nom),
  ];
  const msgEtat = lireChaine(etatObj.message);
  if (msgEtat) {
    textesMessages.unshift(msgEtat);
  }

  return {
    id,
    nom,
    cotation: lireChaine(obj.cotation),
    etatCode,
    libelleEtat,
    dateIso,
    forcageEtat: forcage ? lireChaine(forcage.etat) : null,
    forcageDepuis: forcage ? lireChaine(forcage.depuis) : null,
    textesAlertes,
    textesMessages,
  };
}

/**
 * Normalise un objet sentier (canonique ou aplati) pour l'affichage d'état.
 *
 * @param item - Objet brut issu de la réponse serveur.
 * @param idx - Position dans la liste.
 * @returns État normalisé du sentier.
 */
export function normaliserSentier(
  item: Readonly<Record<string, unknown>>,
  idx: number,
): SentierEtatNormalise {
  if (item.etat && typeof item.etat === "object") {
    return normaliserDepuisCanonique(
      item,
      item.etat as Readonly<Record<string, unknown>>,
      idx,
    );
  }
  const id =
    lireChaine(item.sentierId) ?? lireChaine(item.id) ?? `sentier-${idx + 1}`;
  const nom = lireChaine(item.nom) ?? id;
  const etatCode = lireChaine(item.etat) ?? "inconnu";
  const libelleEtat =
    lireChaine(item.etatAffiche) ??
    LABELS_ETAT_SENTIER[etatCode as keyof typeof LABELS_ETAT_SENTIER] ??
    etatCode;
  const dateIso = lireChaine(item.dateInfoEtat);

  return {
    id,
    nom,
    cotation: lireChaine(item.cotation),
    etatCode,
    libelleEtat,
    dateIso,
    forcageEtat: null,
    forcageDepuis: null,
    textesAlertes: extraireMessagesObjets(item.alertes),
    textesMessages: extraireMessagesObjets(item.messages),
  };
}
