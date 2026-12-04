/**
 * CASE-GPX-16 — Fichiers des jeux de référence conformes au schéma GPX 1.1
 * (SPEC-GPX-03 AC-1, REQ-110, ADR-010, ADR-011 pts 7, 15, 16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (`xmllint-wasm`) — chaîne production : document → écriture
 * XML → validation XSD, horloge injectée, schéma embarqué sans téléchargement.
 * Hors portée : refus fichier non conforme (`CASE-GPX-20`), contenu métier
 * (`CASE-GPX-07`..`12`), restitution noms (`CASE-GPX-17`/`18`), import appareil
 * (`CASE-GPX-18`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts domaine) :
 * - `construireDocumentGpx` ← `server/src/domain/gpx/index.js`
 *   (SRV-DOM-029 → SRV-DOM-028 ; simplification via SRV-DOM-027 si plafond,
 *   signature-server-domain.md)
 * - `creerEcrivainXmlGpx` ← `server/src/libs/gpx/gpx-xml-writer.lib.js`
 *   (SRV-LIB-026, signature-server-libs.md ; port SRV-TYP-012)
 * - `creerValidateurXsdGpx` ← `server/src/libs/gpx/gpx-xsd-validator.lib.js`
 *   (SRV-LIB-027, signature-server-libs.md ; port `ValidateurXsdGpx` ADR-010)
 * - types ports ← `server/src/types/gpx-tools.types.js` (SRV-TYP-012,
 *   signature-server-fondations.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  construireDocumentGpx,
  type ContexteDocumentGpx,
  type DocumentGpx,
  type ProductionDocumentGpx,
} from "../../../src/domain/gpx/index.js";
import { creerEcrivainXmlGpx } from "../../../src/libs/gpx/gpx-xml-writer.lib.js";
import { creerValidateurXsdGpx } from "../../../src/libs/gpx/gpx-xsd-validator.lib.js";
import type { Horloge } from "../../../src/types/clock.types.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const REPERTOIRE_JEUX = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx",
);

/** Données CASE — schéma XSD GPX 1.1 embarqué (ADR-011 pt 16, ADR-010 pt 12). */
const CHEMIN_SCHEMA_GPX_1_1 = path.join(
  RACINE_PROJET,
  "server/assets/gpx/gpx-1.1.xsd",
);

/** Données CASE — horloge injectée 15/01/2027 à 02h00 UTC (processus UTC). */
const INSTANT_UTC = Object.freeze(new Date("2027-01-15T02:00:00.000Z"));

/** Résultat attendu — attributs GPX 1.1 (ADR-010 pt 5). */
const VERSION_GPX = "1.1";
const ESPACE_NOMS_GPX_1_1 = "http://www.topografix.com/GPX/1/1";
const ESPACE_NOMS_GPX_1_0 = "http://www.topografix.com/GPX/1/0";
const ENCODAGE_UTF8 = "UTF-8";

/**
 * Données CASE — 11 jeux de référence (Gherkin).
 * Fichiers nommés d'après les fiches croisées / libellés du panel ; le plafond
 * du jeu 7 est lu dans `contexte.parametres` du JSON (jamais écrit en dur).
 */
const JEUX_REFERENCE = Object.freeze([
  Object.freeze({
    n: 1,
    fichier: "la-possession-mafate-aller-simple.json",
    libelle: "La Possession → Mafate, aller simple",
  }),
  Object.freeze({
    n: 2,
    fichier: "la-possession-mafate-aller-retour.json",
    libelle: "La Possession → Mafate, aller-retour",
  }),
  Object.freeze({
    n: 3,
    fichier: "roche-ecrite-aller-simple.json",
    libelle: "Roche Écrite, aller simple",
  }),
  Object.freeze({
    n: 4,
    fichier: "aller-retour-roche-ecrite.json",
    libelle: "Roche Écrite, aller-retour",
  }),
  Object.freeze({
    n: 5,
    fichier: "piton-des-neiges-aller-simple.json",
    libelle: "Piton des Neiges, aller simple",
  }),
  Object.freeze({
    n: 6,
    fichier: "piton-des-neiges-aller-retour.json",
    libelle: "Piton des Neiges, aller-retour",
  }),
  Object.freeze({
    n: 7,
    fichier: "trace-longue-50km.json",
    libelle: "trace d'environ 50 km, simplifiée sous le plafond de points",
  }),
  Object.freeze({
    n: 8,
    fichier: "noms-accentues-caracteres-speciaux.json",
    libelle: "noms accentués et caractères spéciaux",
  }),
  Object.freeze({
    n: 9,
    fichier: "point-sans-altitude.json",
    libelle: "point sans altitude",
  }),
  Object.freeze({
    n: 10,
    fichier: "parcours-sans-point-eau.json",
    libelle: "parcours sans point d'eau",
  }),
  Object.freeze({
    n: 11,
    fichier: "points-eau-source-indisponible.json",
    libelle: "source des points d'eau indisponible",
  }),
] as const);

type JeuGpx16 = {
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

function creerHorloge(instant: Date): Horloge {
  return Object.freeze({
    maintenant: () => new Date(instant.getTime()),
  });
}

function chargerJeu(nomFichier: string): JeuGpx16 {
  const brut = JSON.parse(
    fs.readFileSync(path.join(REPERTOIRE_JEUX, nomFichier), "utf8"),
  ) as JeuGpx16;
  return gelerProfond(brut) as JeuGpx16;
}

function documentDe(
  production: ProductionDocumentGpx | DocumentGpx,
): DocumentGpx {
  if (
    production !== null &&
    typeof production === "object" &&
    "document" in production &&
    (production as ProductionDocumentGpx).document != null
  ) {
    return (production as ProductionDocumentGpx).document!;
  }
  return production as DocumentGpx;
}

/**
 * Vues permissives des outils GPX : le CASE n'impose pas les noms de méthode
 * ni de champ de résultat, l'adaptateur essaie donc les variantes usuelles.
 */
type EcrivainXmlInspecte = {
  readonly ecrire?: (document: DocumentGpx) => string;
  readonly ecrireXml?: (document: DocumentGpx) => string;
};
type ResultatValidationInspecte = {
  readonly isConforme?: boolean;
  readonly conforme?: boolean;
  readonly valide?: boolean;
  readonly ecarts?: readonly unknown[];
  readonly erreurs?: readonly unknown[];
};
type ValidateurXsdInspecte = {
  readonly valider?: (xml: string) => Promise<ResultatValidationInspecte>;
  readonly validerXml?: (xml: string) => Promise<ResultatValidationInspecte>;
};

function xmlProduit(
  ecrivain: EcrivainXmlInspecte,
  document: DocumentGpx,
): string {
  if (typeof ecrivain.ecrire === "function") {
    return ecrivain.ecrire(document);
  }
  if (typeof ecrivain.ecrireXml === "function") {
    return ecrivain.ecrireXml(document);
  }
  throw new Error("EcrivainXmlGpx : méthode d'écriture introuvable");
}

async function resultatValidation(
  validateur: ValidateurXsdInspecte,
  xml: string,
): Promise<ResultatValidationInspecte> {
  // Validation XSD asynchrone (`ValidateurXsdGpx.valider`) : attendue.
  if (typeof validateur.valider === "function") {
    return await validateur.valider(xml);
  }
  if (typeof validateur.validerXml === "function") {
    return await validateur.validerXml(xml);
  }
  throw new Error("ValidateurXsdGpx : méthode de validation introuvable");
}

function estConforme(resultat: ResultatValidationInspecte): boolean {
  if (typeof resultat.isConforme === "boolean") {
    return resultat.isConforme;
  }
  if (typeof resultat.conforme === "boolean") {
    return resultat.conforme;
  }
  if (typeof resultat.valide === "boolean") {
    return resultat.valide;
  }
  const ecarts = resultat.ecarts ?? resultat.erreurs ?? [];
  return Array.isArray(ecarts) && ecarts.length === 0;
}

function texteEcarts(resultat: ResultatValidationInspecte): string {
  const ecarts = resultat.ecarts ?? resultat.erreurs ?? [];
  if (!Array.isArray(ecarts) || ecarts.length === 0) {
    return "(aucun écart listé)";
  }
  return ecarts
    .map((e) => (typeof e === "string" ? e : JSON.stringify(e)))
    .join("\n");
}

function declarationEncodageUtf8(xml: string): boolean {
  const prologue = xml.slice(0, 200);
  return /encoding\s*=\s*["']UTF-8["']/i.test(prologue);
}

function attributVersion(xml: string): string | null {
  // Attribut de l'élément racine <gpx> (pas la déclaration <?xml version="1.0"?>).
  const racine = xml.match(/<gpx\b[^>]*>/)?.[0] ?? "";
  const m = racine.match(/\bversion\s*=\s*["']([^"']+)["']/);
  return m?.[1] ?? null;
}

function declareEspaceNomsGpx11(xml: string): boolean {
  return (
    xml.includes(`xmlns="${ESPACE_NOMS_GPX_1_1}"`) ||
    xml.includes(`xmlns='${ESPACE_NOMS_GPX_1_1}'`)
  );
}

function declareEspaceNomsGpx10(xml: string): boolean {
  return (
    xml.includes(`xmlns="${ESPACE_NOMS_GPX_1_0}"`) ||
    xml.includes(`xmlns='${ESPACE_NOMS_GPX_1_0}'`) ||
    xml.includes("GPX/1/0")
  );
}

describe("CASE-GPX-16 — conformité schéma GPX 1.1 des jeux de référence", () => {
  it("test_CASE_GPX_16_fichiers_conformes_schema_gpx_1_1 — prérequis schéma embarqué", () => {
    // Schéma lu dans le dépôt, sans téléchargement (revue CASE / ADR-011 pt 16).
    expect(
      fs.existsSync(CHEMIN_SCHEMA_GPX_1_1),
      `schéma attendu : ${CHEMIN_SCHEMA_GPX_1_1}`,
    ).toBe(true);
    expect(JEUX_REFERENCE.length, "11 jeux de référence").toBe(11);
  });

  it.each(JEUX_REFERENCE)(
    "test_CASE_GPX_16_fichiers_conformes_schema_gpx_1_1 — jeu $n : $libelle",
    async (jeu) => {
      const horloge = creerHorloge(INSTANT_UTC);
      const ecrivain = creerEcrivainXmlGpx();
      const validateur = creerValidateurXsdGpx({
        cheminSchema: CHEMIN_SCHEMA_GPX_1_1,
      });

      const charge = chargerJeu(jeu.fichier);
      const contexteBrut = charge.contexte as ContexteDocumentGpx & {
        parametres?: { plafondPoints?: number };
        instantPreparation?: Date;
      };

      // Jeu 7 : plafond lu dans les paramètres du jeu (inférieur au nbre de points).
      if (jeu.n === 7) {
        const plafond = contexteBrut.parametres?.plafondPoints;
        expect(
          typeof plafond === "number" && Number.isFinite(plafond),
          "jeu 7 : plafondPoints présent dans les paramètres du test",
        ).toBe(true);
      }

      const contexte = gelerProfond({
        ...contexteBrut,
        instantPreparation: horloge.maintenant(),
      }) as ContexteDocumentGpx;
      expect(Object.isFrozen(contexte)).toBe(true);

      // Chaîne production : document → XML → validation XSD (même outil qu'en prod).
      const production = construireDocumentGpx(contexte);
      const document = documentDe(production);
      const xml = xmlProduit(ecrivain, document);
      const validation = await resultatValidation(validateur, xml);

      expect(
        estConforme(validation),
        `écarts XSD jeu ${jeu.n} (${jeu.libelle}) :\n${texteEcarts(validation)}`,
      ).toBe(true);

      expect(attributVersion(xml), "attribut version").toBe(VERSION_GPX);
      expect(
        declareEspaceNomsGpx11(xml),
        `xmlns GPX 1.1 attendu (${ESPACE_NOMS_GPX_1_1})`,
      ).toBe(true);
      // Échoue si l'espace de noms GPX 1.0 est volontairement utilisé (revue CASE).
      expect(
        declareEspaceNomsGpx10(xml),
        "espace de noms GPX 1.0 interdit",
      ).toBe(false);
      expect(
        declarationEncodageUtf8(xml),
        "encodage UTF-8 déclaré dans le prologue XML",
      ).toBe(true);
    },
  );
});
