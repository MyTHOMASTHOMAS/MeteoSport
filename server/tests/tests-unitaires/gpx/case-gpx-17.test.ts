/**
 * CASE-GPX-17 — Noms accentués et caractères spéciaux restitués sans
 * altération (SPEC-GPX-03 AC-2, REQ-110, ADR-010 pt 7, ADR-011 pts 7, 16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (écriture XML + XSD) — document → XML → validation,
 * relecture des noms via analyseur, sans base ni réseau.
 * Hors portée : translittération du nom de fichier (`CASE-GPX-10`), affichage
 * appareil (`CASE-GPX-18`), forme exacte des entités XML.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts domaine) :
 * - `construireDocumentGpx` ← `server/src/domain/gpx/index.js`
 *   (SRV-DOM-029 → SRV-DOM-028, signature-server-domain.md)
 * - `creerEcrivainXmlGpx` ← `server/src/libs/gpx/gpx-xml-writer.lib.js`
 *   (SRV-LIB-026, signature-server-libs.md)
 * - `creerValidateurXsdGpx` ← `server/src/libs/gpx/gpx-xsd-validator.lib.js`
 *   (SRV-LIB-027, signature-server-libs.md ; port ValidateurXsdGpx ADR-010)
 * - ports ← `server/src/types/gpx-tools.types.js` (SRV-TYP-012,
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

/** Données CASE — jeu de référence. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx/noms-accentues-caracteres-speciaux.json",
);

/** Données CASE — schéma XSD embarqué (ADR-011 pt 16). */
const CHEMIN_SCHEMA_GPX_1_1 = path.join(
  RACINE_PROJET,
  "server/assets/gpx/gpx-1.1.xsd",
);

/** Horloge figée pour déterminisme (ADR-011 pt 6/7) — hors Données nominales. */
const INSTANT_UTC = Object.freeze(new Date("2027-01-15T02:00:00.000Z"));

/** Données CASE — noms d'origine (caractère pour caractère). */
const DEPART = "Îlet à Cordes";
const ARRIVEE = 'Gîte "Bras <Rouge>" & l\'Ancien';
const POINT_EAU = "Source de l'Îlet";
const PARCOURS_ROCHE_ECRITE = "Roche Écrite";
const PARCOURS_PITON = "Piton des Neiges";

/** Résultat attendu — 5 noms restitués après lecture XML. */
const NOMS_ATTENDUS = Object.freeze([
  DEPART,
  ARRIVEE,
  POINT_EAU,
  PARCOURS_ROCHE_ECRITE,
  PARCOURS_PITON,
] as const);

/** Résultat attendu — formes translittérées interdites dans le contenu. */
const FORMES_SANS_ACCENT_INTERDITES = Object.freeze([
  "Roche Ecrite",
  "Ilet a Cordes",
  "Gite",
] as const);

/** Données CASE — caractères réservés présents. */
const CARACTERES_RESERVES = Object.freeze(["&", "<", ">", "'", '"'] as const);

type ParcoursJeu17 = {
  readonly id?: string;
  readonly contexte: ContexteDocumentGpx;
  readonly nomsAttendus?: readonly string[];
};

type JeuGpx17 = {
  readonly parcours?: readonly ParcoursJeu17[];
  readonly contextes?: readonly ParcoursJeu17[];
  readonly contexte?: ContexteDocumentGpx;
  readonly autresParcours?: readonly ParcoursJeu17[];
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

function chargerJeu(): JeuGpx17 {
  const brut = JSON.parse(fs.readFileSync(CHEMIN_JEU, "utf8")) as JeuGpx17;
  return gelerProfond(brut);
}

/** Trois parcours du Gherkin (Îlet→Gîte + point d'eau, Roche Écrite, Piton). */
function listerParcours(jeu: JeuGpx17): readonly ParcoursJeu17[] {
  // Variables typées : Array.isArray sur un tableau readonly réduit les éléments à any.
  if (Array.isArray(jeu.parcours) && jeu.parcours.length > 0) {
    const parcours: readonly ParcoursJeu17[] = jeu.parcours;
    return parcours;
  }
  if (Array.isArray(jeu.contextes) && jeu.contextes.length > 0) {
    const contextes: readonly ParcoursJeu17[] = jeu.contextes;
    return contextes;
  }
  const liste: ParcoursJeu17[] = [];
  if (jeu.contexte) {
    liste.push({ id: "principal", contexte: jeu.contexte });
  }
  if (Array.isArray(jeu.autresParcours)) {
    const autres: readonly ParcoursJeu17[] = jeu.autresParcours;
    liste.push(...autres);
  }
  return Object.freeze(liste);
}

function documentDe(
  production: ProductionDocumentGpx | DocumentGpx,
): DocumentGpx {
  if (
    production !== null &&
    typeof production === "object" &&
    "document" in production &&
    (production).document != null
  ) {
    return (production).document;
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

/** Décode les entités XML 1.0 (analyseur de restitution des noms). */
function decoderEntitesXml(texte: string): string {
  return texte
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Analyseur standard minimal : textes d'éléments (hors prologue / commentaires),
 * avec décodage des entités — compare les noms caractère pour caractère.
 */
function textesElementsXml(xml: string): readonly string[] {
  const sansPrologue = xml.replace(/<\?xml[\s\S]*?\?>/i, "");
  const sansCommentaires = sansPrologue.replace(/<!--[\s\S]*?-->/g, "");
  const textes: string[] = [];
  const re = />([^<]+)</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sansCommentaires)) !== null) {
    const brut = m[1] ?? "";
    if (brut.trim() === "") {
      continue;
    }
    textes.push(decoderEntitesXml(brut));
  }
  return Object.freeze(textes);
}

/** `&` non suivi d'une entité XML dans le texte brut. */
function ampNonEchappes(xml: string): number {
  const re = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  return (xml.match(re) ?? []).length;
}

/**
 * `<` dans un texte d'élément : tout `<` du corps doit ouvrir une balise
 * (ou déclaration) — un `<` littéral non échappé dans un texte échoue.
 */
function inferieursNonEchappesDansTextes(xml: string): number {
  const sansPrologue = xml.replace(/<\?xml[\s\S]*?\?>/i, "");
  const corps = sansPrologue.replace(/<!--[\s\S]*?-->/g, "");
  // Segments texte entre `>` et le prochain `<` : aucun `<` n'y figure par
  // construction ; on cherche plutôt `&lt;` déjà compté comme échappé.
  // Un `<` réservé non échappé apparaîtrait comme rupture de balise invalide :
  // on compte les `<` qui ne démarrent pas un nom de balise / fin de balise.
  const re = /<(?![/!?]?[A-Za-z_:])/g;
  return (corps.match(re) ?? []).length;
}

function produireXml(
  contexte: ContexteDocumentGpx,
  horloge: Horloge,
  ecrivain: EcrivainXmlInspecte,
): string {
  const contexteFige = gelerProfond({
    ...contexte,
    instantPreparation:
      (contexte as { instantPreparation?: Date }).instantPreparation ??
      horloge.maintenant(),
  }) as ContexteDocumentGpx;
  expect(Object.isFrozen(contexteFige)).toBe(true);
  const production = construireDocumentGpx(contexteFige);
  return xmlProduit(ecrivain, documentDe(production));
}

describe("CASE-GPX-17 — noms accentués et caractères spéciaux", () => {
  it("test_CASE_GPX_17_noms_accentues_et_caracteres_speciaux_restitues", async () => {
    expect(fs.existsSync(CHEMIN_SCHEMA_GPX_1_1)).toBe(true);
    expect(CARACTERES_RESERVES).toEqual(
      Object.freeze(["&", "<", ">", "'", '"'] as const),
    );

    const horloge = creerHorloge(INSTANT_UTC);
    const ecrivain = creerEcrivainXmlGpx();
    const validateur = creerValidateurXsdGpx({
      cheminSchema: CHEMIN_SCHEMA_GPX_1_1,
    });

    const jeu = chargerJeu();
    const parcours = listerParcours(jeu);
    expect(parcours.length, "3 fichiers / parcours attendus").toBe(3);

    const xmlProduits: string[] = [];
    const textesLus: string[] = [];

    for (const p of parcours) {
      const xml = produireXml(p.contexte, horloge, ecrivain);
      // Lecture UTF-8 du contenu produit (string JS = UTF-16, octets source UTF-8).
      const xmlUtf8 = Buffer.from(xml, "utf8").toString("utf8");
      xmlProduits.push(xmlUtf8);

      expect(
        declarationEncodageUtf8(xmlUtf8),
        "encodage UTF-8 déclaré",
      ).toBe(true);

      const validation = await resultatValidation(validateur, xmlUtf8);
      expect(
        estConforme(validation),
        `écarts XSD (${p.id ?? "?"}) :\n${texteEcarts(validation)}`,
      ).toBe(true);

      expect(
        ampNonEchappes(xmlUtf8),
        "aucun « & » non échappé dans le texte brut",
      ).toBe(0);
      expect(
        inferieursNonEchappesDansTextes(xmlUtf8),
        "aucun « < » non échappé dans un texte d'élément",
      ).toBe(0);

      for (const forme of FORMES_SANS_ACCENT_INTERDITES) {
        expect(
          xmlUtf8.includes(forme),
          `translittération interdite dans le contenu : « ${forme} »`,
        ).toBe(false);
      }

      textesLus.push(...textesElementsXml(xmlUtf8));
    }

    expect(xmlProduits.length, "fichiers conformes au schéma").toBe(3);

    // 5 noms identiques après lecture XML (départ, arrivée, point d'eau,
    // Roche Écrite, Piton des Neiges).
    for (const nom of NOMS_ATTENDUS) {
      const present = textesLus.some((t) => t.includes(nom) || t === nom);
      expect(
        present,
        `nom restitué caractère pour caractère : « ${nom} »`,
      ).toBe(true);
    }

    // Échoue si l'échappement de « & » est volontairement retiré (revue CASE) :
    // un XML contenant le littéral « & » hors entité dans l'arrivée serait
    // déjà compté ci-dessus ; on rejoue sur le premier fichier.
    const premier = xmlProduits[0]!;
    expect(ampNonEchappes(premier)).toBe(0);
    expect(premier.includes("&amp;") || !ARRIVEE.includes("&")).toBe(true);
  });
});
