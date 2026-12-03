/**
 * CASE-TRAIL-68 — États, dates et messages des sentiers à l'écran
 * (SPEC-TRAIL-05 AC-1 et AC-4 interface ; REQ-004, REQ-103, REQ-104 ;
 * équipe : libellés indicatifs).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponse serveur simulée ; fuseau processus UTC ; dates affichées
 * à l'heure de La Réunion (UTC+4).
 *
 * Frontière : calcul états/dates → TRAIL-18..21 ; multi-dates → TRAIL-18 ;
 * forçage ouvert en alerte → TRAIL-35 ; alertes admin → TRAIL-34 ;
 * cotation → TRAIL-70 ; couleurs/icônes/carte hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailStatusList` ← WEB-FT-014 (`signature-web-components.md`)
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`) — hôte éventuel
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`)
 * - `ETAT_SENTIER_*` ← SHD-CST-004 ; fuseau ← SHD-CST-007 ;
 *   `formaterDateHeureReunion` ← SHD-UTL-001 (`signature-shared.md`)
 * - Schéma itinéraire ← SHD-SCH-006 (`signature-shared.md`)
 */
import {
  cleanup,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailStatusList } from "../../../src/components/features/trail/trail-status-list.js";

const FUSEAU_PROCESSUS = "UTC";

/** Dates UTC de la réponse — Données CASE (heure La Réunion = UTC+4). */
const DATE_S1_UTC = "2027-01-15T02:00:00.000Z"; // 06h00 Réunion
const DATE_S2_UTC = "2027-01-14T14:00:00.000Z"; // 18h00 Réunion (forçage)
const DATE_S3_UTC = "2027-01-15T01:00:00.000Z"; // 05h00 Réunion
const DATE_S4_UTC = "2027-01-13T02:00:00.000Z"; // 06h00 Réunion
const DATE_S6_UTC = "2027-01-15T02:30:00.000Z"; // 06h30 Réunion

/** Affichages attendus à La Réunion (pas en UTC). */
const DATE_S1_AFFICHEE = Object.freeze(["15/01/2027", "06h00", "06:00"]);
const DATE_S2_AFFICHEE = Object.freeze(["14/01/2027", "18h00", "18:00"]);
const DATE_S3_AFFICHEE = Object.freeze(["15/01/2027", "05h00", "05:00"]);
const DATE_S4_AFFICHEE = Object.freeze(["13/01/2027", "06h00", "06:00"]);
const DATE_S6_AFFICHEE = Object.freeze(["15/01/2027", "06h30", "06:30"]);

/** Pièges UTC — ne doivent PAS apparaître comme heure affichée. */
const PIEGE_UTC_S1 = Object.freeze(["02h00", "02:00"]);
const PIEGE_UTC_S2 = Object.freeze(["14h00", "14:00"]);

const LIBELLE_OUVERT = "ouvert";
const LIBELLE_FERME = "fermé";
const LIBELLE_DESACTIVE = "désactivé par une règle de sécurité";
const LIBELLE_INCONNU = "inconnu — source indisponible";
const LIBELLE_DEFAUT = "aucune information d'état — disponible par défaut";
const LIBELLE_NON_EVALUABLE = "non évaluable";

const REGLE_RADIER = "radier submersible";
const REGLE_PLUIE = "pluie forte";
const ZONE_MAFATE = "Cirque de Mafate";
const HEURE_PASSAGE_RETOUR = "13h10";

type SentierReponse = {
  readonly sentierId: string;
  readonly nom: string;
  readonly etat: string;
  readonly etatAffiche: string;
  readonly dateInfoEtat: string | null;
  readonly desactive: boolean;
  readonly alertes: readonly Record<string, unknown>[];
  readonly messages: readonly Record<string, unknown>[];
};

/**
 * Réponse serveur simulée — Données / Gherkin (6 sentiers).
 * Dates en UTC ; libellés et messages déjà calculés côté serveur.
 */
function reponseServeurSimulee(): {
  readonly trajetChoisi: {
    readonly passages: readonly SentierReponse[];
    readonly etatsSentiers: readonly SentierReponse[];
  };
} {
  const sentiers = Object.freeze([
    Object.freeze({
      sentierId: "S1",
      nom: "S1",
      etat: ETAT_SENTIER_OUVERT,
      etatAffiche: LIBELLE_OUVERT,
      dateInfoEtat: DATE_S1_UTC,
      desactive: false,
      alertes: Object.freeze([] as Record<string, unknown>[]),
      messages: Object.freeze([] as Record<string, unknown>[]),
    }),
    Object.freeze({
      sentierId: "S2",
      nom: "S2",
      etat: ETAT_SENTIER_FERME,
      etatAffiche: LIBELLE_FERME,
      dateInfoEtat: DATE_S2_UTC,
      desactive: true,
      alertes: Object.freeze([
        Object.freeze({
          type: "fermeture",
          code: "SENTIER_FERME",
          message: "Sentier fermé",
        }),
      ]),
      messages: Object.freeze([] as Record<string, unknown>[]),
    }),
    Object.freeze({
      sentierId: "S3",
      nom: "S3",
      etat: ETAT_SENTIER_DESACTIVE,
      etatAffiche: LIBELLE_DESACTIVE,
      dateInfoEtat: DATE_S3_UTC,
      desactive: true,
      alertes: Object.freeze([
        Object.freeze({
          type: "regle_securite",
          code: "REGLE_DECLENCHEE",
          regle: REGLE_RADIER,
          sensibilite: REGLE_RADIER,
          sensPassage: SENS_PASSAGE_RETOUR,
          passage: "retour",
          heurePassage: "2027-01-15T09:10:00.000Z", // 13h10 Réunion
          message: `${REGLE_RADIER} — retour à partir de ${HEURE_PASSAGE_RETOUR}`,
        }),
      ]),
      messages: Object.freeze([] as Record<string, unknown>[]),
    }),
    Object.freeze({
      sentierId: "S4",
      nom: "S4",
      etat: "inconnu",
      etatAffiche: LIBELLE_INCONNU,
      dateInfoEtat: DATE_S4_UTC,
      desactive: false,
      alertes: Object.freeze([] as Record<string, unknown>[]),
      messages: Object.freeze([
        Object.freeze({
          type: "source_indisponible",
          code: "INVITE_VERIFIER",
          sentierId: "S4",
          message:
            "S4 : source indisponible — vérifiez l'état avant de partir",
        }),
      ]),
    }),
    Object.freeze({
      sentierId: "S5",
      nom: "S5",
      etat: "defaut",
      etatAffiche: LIBELLE_DEFAUT,
      dateInfoEtat: null,
      desactive: false,
      alertes: Object.freeze([] as Record<string, unknown>[]),
      messages: Object.freeze([] as Record<string, unknown>[]),
    }),
    Object.freeze({
      sentierId: "S6",
      nom: "S6",
      etat: ETAT_SENTIER_OUVERT,
      etatAffiche: LIBELLE_OUVERT,
      dateInfoEtat: DATE_S6_UTC,
      desactive: false,
      alertes: Object.freeze([] as Record<string, unknown>[]),
      messages: Object.freeze([
        Object.freeze({
          type: "regle_non_evaluable",
          code: "NON_EVALUABLE",
          regle: REGLE_PLUIE,
          sensibilite: REGLE_PLUIE,
          issue: LIBELLE_NON_EVALUABLE,
          zone: ZONE_MAFATE,
          zoneId: "Z_MAFATE",
          sentierId: "S6",
          message: `S6 — ${REGLE_PLUIE} ${LIBELLE_NON_EVALUABLE} (${ZONE_MAFATE}) ; vérifiez l'état avant de partir`,
        }),
      ]),
    }),
  ]) as readonly SentierReponse[];

  return Object.freeze({
    trajetChoisi: Object.freeze({
      passages: sentiers,
      etatsSentiers: sentiers,
    }),
  });
}

function monterListe(): void {
  const reponse = reponseServeurSimulee();
  render(
    <TrailStatusList
      trajetChoisi={reponse.trajetChoisi as never}
      passages={reponse.trajetChoisi.passages as never}
      etatsSentiers={reponse.trajetChoisi.etatsSentiers as never}
      sentiers={reponse.trajetChoisi.etatsSentiers as never}
    />,
  );
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Zone d'écran propre à un sentier (revue CASE).
 */
function zoneSentier(sentierId: string): HTMLElement {
  const parTestId =
    screen.queryByTestId(`etat-sentier-${sentierId}`) ??
    screen.queryByTestId(`sentier-${sentierId}`) ??
    screen.queryByTestId(`trail-status-${sentierId}`);
  if (parTestId) return parTestId;

  const parRegion = screen.queryByRole("region", {
    name: new RegExp(sentierId, "i"),
  });
  if (parRegion) return parRegion;

  const parArticle = screen.queryByRole("listitem", {
    name: new RegExp(sentierId, "i"),
  });
  if (parArticle) return parArticle;

  const parGroupe = screen.queryByRole("group", {
    name: new RegExp(sentierId, "i"),
  });
  if (parGroupe) return parGroupe;

  // Repli : élément dont le texte commence par l'identifiant du sentier.
  const candidats = screen.getAllByText(new RegExp(`\\b${sentierId}\\b`));
  expect(
    candidats.length,
    `zone propre au sentier ${sentierId}`,
  ).toBeGreaterThan(0);
  const conteneur =
    candidats[0]!.closest("[data-sentier-id], li, article, section, tr") ??
    candidats[0]!.parentElement;
  expect(conteneur, `conteneur ${sentierId}`).toBeTruthy();
  return conteneur as HTMLElement;
}

function texteZone(zone: HTMLElement): string {
  return zone.textContent ?? "";
}

function contientDateAffichee(
  texte: string,
  motifs: readonly string[],
): boolean {
  const t = sansAccents(texte);
  const jour = motifs[0] ? sansAccents(motifs[0]) : "";
  const heureA = motifs[1] ? sansAccents(motifs[1]) : "";
  const heureB = motifs[2] ? sansAccents(motifs[2]) : "";
  const aJour = jour.length > 0 && t.includes(jour);
  const aHeure =
    (heureA.length > 0 && t.includes(heureA)) ||
    (heureB.length > 0 && t.includes(heureB));
  return aJour && aHeure;
}

function aAlerteFermeture(texte: string): boolean {
  const t = sansAccents(texte);
  return t.includes("ferm") || t.includes("fermeture");
}

function aInviteVerifier(texte: string): boolean {
  const t = sansAccents(texte);
  return (
    (t.includes("verifie") || t.includes("verifier")) &&
    (t.includes("avant de partir") || t.includes("etat"))
  );
}

function aSourceIndisponible(texte: string): boolean {
  const t = sansAccents(texte);
  return t.includes("source indisponible") || t.includes(sansAccents(LIBELLE_INCONNU));
}

describe("CASE-TRAIL-68 — états, dates et messages affichés", () => {
  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
    // Calcul manuel : 06h00 Réunion → 02h00 UTC.
    expect(DATE_S1_UTC).toBe("2027-01-15T02:00:00.000Z");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_68_etats_dates_et_messages_affiches", () => {
    monterListe();

    const z1 = zoneSentier("S1");
    const z2 = zoneSentier("S2");
    const z3 = zoneSentier("S3");
    const z4 = zoneSentier("S4");
    const z5 = zoneSentier("S5");
    const z6 = zoneSentier("S6");

    const t1 = texteZone(z1);
    const t2 = texteZone(z2);
    const t3 = texteZone(z3);
    const t4 = texteZone(z4);
    const t5 = texteZone(z5);
    const t6 = texteZone(z6);

    // ——— Six états distincts, chacun avec le bon sentier ———
    expect(sansAccents(t1)).toMatch(/ouvert/);
    expect(sansAccents(t2)).toMatch(/ferm/);
    expect(sansAccents(t3)).toMatch(/desactiv|regle de securite/);
    // Comparaison exacte du libellé inconnu (revue CASE).
    expect(t4).toContain(LIBELLE_INCONNU);
    // S5 : sens « disponible par défaut », distinct d'ouvert et d'inconnu.
    expect(sansAccents(t5)).toMatch(
      /aucune information|disponible par defaut/,
    );
    expect(sansAccents(t5)).not.toMatch(/^ouvert$/);
    expect(t5).not.toContain(LIBELLE_INCONNU);
    expect(sansAccents(t6)).toMatch(/ouvert/);

    // Les six libellés d'état sont distinguables deux à deux.
    const etats = [
      sansAccents(t1),
      sansAccents(t2),
      sansAccents(t3),
      sansAccents(t4),
      sansAccents(t5),
      sansAccents(t6),
    ];
    // S1 et S6 sont tous deux « ouvert » au niveau état ; le reste doit différer.
    expect(new Set([etats[1], etats[2], etats[3], etats[4]]).size).toBe(4);

    // ——— Cinq dates à l'heure de La Réunion ; aucune pour S5 ———
    expect(contientDateAffichee(t1, DATE_S1_AFFICHEE)).toBe(true);
    expect(contientDateAffichee(t2, DATE_S2_AFFICHEE)).toBe(true);
    expect(contientDateAffichee(t3, DATE_S3_AFFICHEE)).toBe(true);
    expect(contientDateAffichee(t4, DATE_S4_AFFICHEE)).toBe(true);
    expect(contientDateAffichee(t6, DATE_S6_AFFICHEE)).toBe(true);

    // S5 : aucune date, même vide (pas de « — » daté inventé).
    expect(contientDateAffichee(t5, DATE_S1_AFFICHEE)).toBe(false);
    expect(contientDateAffichee(t5, DATE_S4_AFFICHEE)).toBe(false);
    expect(sansAccents(t5)).not.toMatch(
      /\d{2}\/\d{2}\/\d{4}.*\d{1,2}\s*h\s*\d{2}|\d{2}:\d{2}/,
    );

    // Pas d'affichage volontaire en UTC pour S1 / S2.
    expect(
      PIEGE_UTC_S1.some((p) => sansAccents(t1).includes(sansAccents(p))) &&
        !contientDateAffichee(t1, DATE_S1_AFFICHEE),
    ).toBe(false);
    expect(sansAccents(t1)).toMatch(/06\s*h\s*00|06:00/);
    expect(sansAccents(t2)).toMatch(/18\s*h\s*00|18:00/);
    expect(sansAccents(t2)).not.toMatch(/14\s*h\s*00|14:00/);
    void PIEGE_UTC_S2;

    // ——— Alertes / messages ———
    expect(aAlerteFermeture(t2), "S2 : alerte de fermeture").toBe(true);

    expect(sansAccents(t3)).toContain(sansAccents(REGLE_RADIER));
    expect(sansAccents(t3)).toMatch(/retour/);
    expect(sansAccents(t3)).toMatch(/13\s*h\s*10|13:10/);

    expect(aInviteVerifier(t4), "S4 : invite à vérifier").toBe(true);
    expect(sansAccents(t4)).toMatch(/s4/);

    expect(
      aSourceIndisponible(t5) && aInviteVerifier(t5),
      "S5 : pas de message de source indisponible",
    ).toBe(false);

    // S6 : « non évaluable » exact + règle + zone + invite.
    expect(t6).toContain(LIBELLE_NON_EVALUABLE);
    expect(sansAccents(t6)).toContain(sansAccents(REGLE_PLUIE));
    expect(sansAccents(t6)).toContain(sansAccents(ZONE_MAFATE));
    expect(sansAccents(t6)).toMatch(/s6/);
    expect(aInviteVerifier(t6), "S6 : invite à vérifier").toBe(true);

    // S1 : ni alerte ni message d'indisponibilité.
    expect(aAlerteFermeture(t1)).toBe(false);
    expect(aSourceIndisponible(t1)).toBe(false);
    expect(aInviteVerifier(t1)).toBe(false);
    expect(sansAccents(t1)).not.toContain(sansAccents(LIBELLE_NON_EVALUABLE));

    // Totaux — Résultat attendu.
    const avecFermetureOuDesactivation = [t2, t3].filter(
      (t) =>
        aAlerteFermeture(t) ||
        sansAccents(t).includes("desactiv") ||
        sansAccents(t).includes("regle"),
    );
    expect(avecFermetureOuDesactivation).toHaveLength(2);

    const avecInvite = [t1, t2, t3, t4, t5, t6].filter((t) =>
      aInviteVerifier(t),
    );
    expect(avecInvite).toHaveLength(2);

    const avecNonEvaluable = [t1, t2, t3, t4, t5, t6].filter((t) =>
      t.includes(LIBELLE_NON_EVALUABLE),
    );
    expect(avecNonEvaluable).toHaveLength(1);

    const sansAlerteNiIndispo = [t1, t5].filter(
      (t) => !aAlerteFermeture(t) && !aSourceIndisponible(t) && !aInviteVerifier(t),
    );
    expect(sansAlerteNiIndispo).toHaveLength(2);

    // Accessibilité textuelle (sans couleurs ni icônes).
    expect(within(z2).getByText(/ferm/i)).toBeTruthy();
    expect(within(z4).getByText(new RegExp(LIBELLE_INCONNU))).toBeTruthy();
  });
});
