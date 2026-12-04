/**
 * CASE-GPX-10 — Nom du parcours, date de préparation (UTC+4), mention d'aide
 * indicative et nom du fichier (SPEC-GPX-02 AC-4, REQ-011, R-14 par extension,
 * ADR-010, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (document + nommage) — ADR-011 pts 1, 2 bis, 6, 7, 15 :
 * horloge injectée, fuseau processus UTC, jeux de référence, sans base ni réseau.
 * Hors portée : sentiers fermés dans la mention (`CASE-GPX-14`), points d'eau
 * (`CASE-GPX-11`), données personnelles (`CASE-GPX-12`), accents contenu
 * (`CASE-GPX-17`), texte exact CGU, en-tête Content-Disposition.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `construireDocumentGpx`, `ELEMENTS_GABARIT_AIDE_INDICATIVE`
 *   ← `server/src/domain/gpx/index.js` (SRV-DOM-029 → SRV-DOM-028,
 *   signature-server-domain.md ; gabarit fixe versionné ADR-010)
 * - types document / production / contexte ← même index gpx/
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md)
 * - `FUSEAU_REUNION` ← `@meteosport/shared/constants/territory.constants.js`
 *   (SHD-CST-007, signature-shared.md) — documentation du décalage UTC+4
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← `@meteosport/shared/constants/trail.constants.js` (SHD-CST-004)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireDocumentGpx,
  ELEMENTS_GABARIT_AIDE_INDICATIVE,
  type ContexteDocumentGpx,
  type DocumentGpx,
  type ProductionDocumentGpx,
} from "../../../src/domain/gpx/index.js";
import type { Horloge } from "../../../src/types/clock.types.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const REPERTOIRE_JEUX = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx",
);

/** Données CASE — horloge injectée (processus en UTC, ADR-011 pt 7). */
const INSTANT_1_UTC = Object.freeze(new Date("2027-01-23T22:30:00.000Z"));
const INSTANT_2_UTC = Object.freeze(new Date("2027-01-23T22:45:00.000Z"));

/** Résultat attendu — 22h30 UTC → 24/01/2027 02h30 (UTC+4). */
const DATE_PREPA_REUNION = "24/01/2027";
const HEURE_PREPA_1 = "02h30";
const HEURE_PREPA_2 = "02h45";
const DATE_FICHIER = "2027-01-24";

/** Données CASE — alerte R-11 et prévision présentes dans le contexte, absentes du fichier. */
const TEXTE_ALERTE_R11 = "éboulement signalé";
const TEXTE_PLUIE = "12 mm";

/** Résultat attendu — noms de fichiers (translittération ASCII). */
const NOM_FICHIER_1 = `meteosport_la-possession_mafate_${DATE_FICHIER}.gpx`;
const NOM_FICHIER_2 = `meteosport_le-brule_roche-ecrite_${DATE_FICHIER}.gpx`;
const NOM_FICHIER_3 = `meteosport_cilaos_piton-des-neiges_${DATE_FICHIER}.gpx`;

/** Résultat attendu — attribut creator (ADR-010 pt 5). */
const CREATOR_ATTENDU = "MeteoSport";

/** Données CASE — 4 éléments du gabarit (le texte exact CGU n'est pas asserté). */
const MOTS_CLES_GABARIT = Object.freeze([
  "aide indicative",
  "bulletins officiels",
  "prévisions météo",
  "avant le départ",
] as const);

type JeuGpx10 = {
  readonly contexte: ContexteDocumentGpx;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function chargerJeu(nomFichier: string): JeuGpx10 {
  const brut = JSON.parse(
    fs.readFileSync(path.join(REPERTOIRE_JEUX, nomFichier), "utf8"),
  ) as JeuGpx10;
  return gelerProfond(brut) as JeuGpx10;
}

function creerHorloge(instant: Date): Horloge {
  return Object.freeze({
    maintenant: () => new Date(instant.getTime()),
  });
}

function produire(
  jeu: JeuGpx10,
  horloge: Horloge,
  typeSortie: string,
): ProductionDocumentGpx {
  const contexte = gelerProfond({
    ...jeu.contexte,
    typeSortie:
      (jeu.contexte as { typeSortie?: string }).typeSortie ?? typeSortie,
    instantPreparation: horloge.maintenant(),
  }) as ContexteDocumentGpx;
  expect(Object.isFrozen(contexte)).toBe(true);
  return construireDocumentGpx(contexte);
}

function documentOuProduction(
  production: ProductionDocumentGpx,
): DocumentGpx {
  return production.document ?? (production as unknown as DocumentGpx);
}

function nomFichierDe(production: ProductionDocumentGpx): string {
  return (
    production.nomFichier ??
    (production as { name?: string }).name ??
    ""
  );
}

/**
 * Vue d'inspection permissive : le CASE n'impose pas où le document porte
 * nom, mention et date (champs à plat, `metadata` GPX ou `metadonnees`).
 */
type DocumentInspecte = DocumentGpx & {
  readonly metadata?: unknown;
  readonly nomParcours?: string;
  readonly mention?: string;
  readonly datePreparation?: string;
  readonly heurePreparation?: string;
  readonly creator?: string;
};

function nomParcoursDe(document: DocumentInspecte): string {
  const meta = document.metadata ?? document.metadonnees ?? {};
  return String(
    document.nomParcours ??
      (meta as { name?: string; nom?: string }).name ??
      (meta as { nom?: string }).nom ??
      "",
  );
}

function mentionDe(document: DocumentInspecte): string {
  const meta = document.metadata ?? document.metadonnees ?? {};
  return String(
    document.mention ??
      (meta as { desc?: string; description?: string }).desc ??
      (meta as { description?: string }).description ??
      "",
  );
}

function dateHeurePreparationDe(document: DocumentInspecte): string {
  const meta = document.metadata ?? document.metadonnees ?? {};
  const morceaux = [
    document.datePreparation,
    document.heurePreparation,
    (meta as { datePreparation?: string }).datePreparation,
    (meta as { heurePreparation?: string }).heurePreparation,
    (meta as { time?: string }).time,
    mentionDe(document),
    nomParcoursDe(document),
  ];
  return morceaux.filter((m) => m != null && m !== "").join(" ");
}

function creatorDe(document: DocumentInspecte): string {
  return String(document.creator ?? document.createur ?? "");
}

/** Sérialise tout le document pour chercher alerte / pluie. */
function texteCompletDocument(document: DocumentGpx): string {
  return JSON.stringify(document);
}

/**
 * Retire uniquement date et heure de préparation pour comparer deux productions
 * (cas limite 4 — déterminisme hors horodatage).
 */
function sansDateHeurePreparation(document: DocumentGpx): unknown {
  const clone = JSON.parse(JSON.stringify(document)) as Record<string, unknown>;
  delete clone.datePreparation;
  delete clone.heurePreparation;
  const meta = (clone.metadata ?? clone.metadonnees) as
    | Record<string, unknown>
    | undefined;
  if (meta) {
    delete meta.time;
    delete meta.datePreparation;
    delete meta.heurePreparation;
  }
  return clone;
}

describe("CASE-GPX-10 — nom parcours, date, mention, nom fichier", () => {
  it("test_CASE_GPX_10_nom_parcours_date_mention_nom_fichier", () => {
    // Fuseau processus = UTC (ADR-011 pt 7) ; décalage La Réunion documenté.
    expect(FUSEAU_REUNION).toBeTruthy();

    const horloge1 = creerHorloge(INSTANT_1_UTC);
    const horloge2 = creerHorloge(INSTANT_2_UTC);

    // Gabarit versionné : 4 éléments, sans recopier le texte CGU dans le test.
    expect(ELEMENTS_GABARIT_AIDE_INDICATIVE.length).toBe(4);
    for (const motCle of MOTS_CLES_GABARIT) {
      const present = ELEMENTS_GABARIT_AIDE_INDICATIVE.some((el) =>
        el.toLowerCase().includes(motCle.toLowerCase()),
      );
      expect(present, `gabarit doit couvrir « ${motCle} »`).toBe(true);
    }

    // --- Situation 1 : La Possession → Mafate, alerte R-11 + pluie 12 mm ---
    const jeu1 = chargerJeu("la-possession-mafate.json");
    const prod1 = produire(jeu1, horloge1, TYPE_SORTIE_ALLER_SIMPLE);
    const doc1 = documentOuProduction(prod1);

    expect(nomParcoursDe(doc1)).toContain("La Possession");
    expect(nomParcoursDe(doc1)).toContain("Mafate");

    const dateHeure1 = dateHeurePreparationDe(doc1);
    expect(dateHeure1).toContain(DATE_PREPA_REUNION);
    expect(dateHeure1).toContain(HEURE_PREPA_1);
    // Échec si la date fichier / affichage restait calée sur le jour UTC 23.
    expect(dateHeure1.includes("23/01/2027")).toBe(false);

    const mention1 = mentionDe(doc1);
    for (const element of ELEMENTS_GABARIT_AIDE_INDICATIVE) {
      expect(mention1, "mention issue du gabarit versionné").toContain(element);
    }

    const texteDoc1 = texteCompletDocument(doc1);
    expect(texteDoc1.includes(TEXTE_ALERTE_R11)).toBe(false);
    expect(texteDoc1.includes(TEXTE_PLUIE)).toBe(false);

    expect(nomFichierDe(prod1)).toBe(NOM_FICHIER_1);
    expect(nomFichierDe(prod1).includes("2027-01-23")).toBe(false);
    expect(creatorDe(doc1)).toBe(CREATOR_ATTENDU);

    // --- Situation 2 : suggestion, lieux saisis ≠ tracé validé ---
    const jeu2 = chargerJeu("suggestion-le-brule-roche-ecrite.json");
    const prod2 = produire(jeu2, horloge1, TYPE_SORTIE_ALLER_SIMPLE);
    const doc2 = documentOuProduction(prod2);

    expect(nomParcoursDe(doc2)).toContain("Le Brûlé");
    expect(nomParcoursDe(doc2)).toContain("Roche Écrite");
    expect(nomParcoursDe(doc2).includes("Saint-Denis")).toBe(false);
    expect(nomFichierDe(prod2)).toBe(NOM_FICHIER_2);
    expect(nomFichierDe(prod2).includes("saint-denis")).toBe(false);
    // Translittération des accents dans le nom de fichier.
    expect(nomFichierDe(prod2)).toContain("le-brule");
    expect(nomFichierDe(prod2)).toContain("roche-ecrite");
    expect(nomFichierDe(prod2).includes("brûlé") || nomFichierDe(prod2).includes("écrite")).toBe(
      false,
    );

    // --- Situation 3 : trajet conseillé autre secteur, aller-retour / demi-tour ---
    const jeu3 = chargerJeu("conseille-autre-secteur-cilaos.json");
    const prod3 = produire(jeu3, horloge1, TYPE_SORTIE_ALLER_RETOUR);
    const doc3 = documentOuProduction(prod3);

    expect(nomParcoursDe(doc3)).toContain("Cilaos");
    expect(nomParcoursDe(doc3)).toContain("Piton des Neiges");
    expect(nomParcoursDe(doc3).includes("Hell-Bourg")).toBe(false);
    expect(nomFichierDe(prod3)).toBe(NOM_FICHIER_3);
    expect(nomFichierDe(prod3).includes("hell-bourg")).toBe(false);
    // Arrivée = point de demi-tour, pas le retour au départ (Cilaos).
    expect(nomFichierDe(prod3).endsWith(`cilaos_${DATE_FICHIER}.gpx`)).toBe(
      false,
    );

    // --- 2e production du 1er document à 22h45 UTC : identique hors date/heure ---
    const prod1bis = produire(jeu1, horloge2, TYPE_SORTIE_ALLER_SIMPLE);
    const doc1bis = documentOuProduction(prod1bis);

    const dateHeure2 = dateHeurePreparationDe(doc1bis);
    expect(dateHeure2).toContain(DATE_PREPA_REUNION);
    expect(dateHeure2).toContain(HEURE_PREPA_2);

    expect(sansDateHeurePreparation(doc1)).toEqual(
      sansDateHeurePreparation(doc1bis),
    );
    expect(nomFichierDe(prod1bis)).toBe(NOM_FICHIER_1);
  });
});
