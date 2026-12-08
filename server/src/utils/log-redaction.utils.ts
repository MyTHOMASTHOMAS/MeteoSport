/**
 * [SRV-UTL-003] Masquage récursif des champs sensibles avant journalisation
 * (`SPEC-AUTH-04` AC-6, `REQ-114`, `ADR-004`, `CASE-AUTH-25`) : mot de passe
 * et son haché, jetons, cookies et identifiants de session, secrets et clés
 * d'API, identifiants intégrés à une adresse de connexion. Fonction pure :
 * l'entrée n'est jamais modifiée, une copie masquée est renvoyée.
 *
 * @packageDocumentation
 */

/** Valeur substituée à toute donnée sensible. */
export const MARQUE_MASQUAGE = "[MASQUÉ]";

/** Profondeur maximale explorée ; au-delà, la valeur est remplacée. */
export const PROFONDEUR_MAX_MASQUAGE = 12;

/** Fragments de nom de champ (normalisé) désignant une donnée sensible. */
const FRAGMENTS_SENSIBLES = Object.freeze([
  "password",
  "motdepasse",
  "passwd",
  "hash",
  "hache",
  "token",
  "jeton",
  "cookie",
  "authorization",
  "secret",
  "apikey",
  "cleapi",
  "sessionid",
  "credential",
] as const);

/** Noms de champ (normalisés) sensibles en totalité. */
const NOMS_SENSIBLES = Object.freeze(
  new Set(["sid", "empreinte", "empreintemotdepasse", "sess", "rawbody"]),
);

/** Identifiants intégrés à une adresse (`schema://utilisateur:secret@hôte`). */
const MOTIF_IDENTIFIANTS_URL = /([a-z][a-z0-9+.-]*:\/\/[^:/\s@]+:)[^@\s/]+@/giu;

/** Jeton porté par un en-tête d'autorisation recopié dans un texte. */
const MOTIF_BEARER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gu;

/** Types d'erreur dont le message peut recopier le corps reçu. */
const ERREURS_RECOPIANT_LE_CORPS = Object.freeze(
  new Set(["SyntaxError", "entity.parse.failed"]),
);

/**
 * Indique si un nom de champ désigne une donnée sensible (casse, tirets et
 * soulignés ignorés).
 *
 * @param nom - Nom du champ.
 * @returns `true` si la valeur du champ doit être masquée.
 */
export function isChampSensible(nom: string): boolean {
  const normalise = nom.toLowerCase().replace(/[-_\s]/gu, "");
  if (NOMS_SENSIBLES.has(normalise)) {
    return true;
  }
  return FRAGMENTS_SENSIBLES.some((fragment) => normalise.includes(fragment));
}

/**
 * Masque les secrets reconnaissables dans un texte libre : identifiants
 * d'une adresse de connexion et jetons d'autorisation.
 *
 * @param texte - Texte à nettoyer.
 * @returns Le texte avec les secrets remplacés.
 */
export function masquerTexte(texte: string): string {
  return texte
    .replace(MOTIF_IDENTIFIANTS_URL, `$1${MARQUE_MASQUAGE}@`)
    .replace(MOTIF_BEARER, `$1 ${MARQUE_MASQUAGE}`);
}

/** État d'un parcours de masquage (propre à un appel). */
type Parcours = {
  readonly vus: WeakSet<object>;
  readonly profondeur: number;
};

function enfant(parcours: Parcours): Parcours {
  return { vus: parcours.vus, profondeur: parcours.profondeur + 1 };
}

function isEnregistrementSimple(
  valeur: object,
): valeur is Readonly<Record<string, unknown>> {
  const prototype: unknown = Object.getPrototypeOf(valeur);
  return prototype === Object.prototype || prototype === null;
}

function masquerErreur(
  erreur: Error,
  parcours: Parcours,
): Readonly<Record<string, unknown>> {
  const champs = erreur as unknown as Readonly<Record<string, unknown>>;
  const type = typeof champs["type"] === "string" ? champs["type"] : undefined;
  const recopieCorps =
    ERREURS_RECOPIANT_LE_CORPS.has(erreur.name) ||
    (type !== undefined && ERREURS_RECOPIANT_LE_CORPS.has(type));
  const proprietes = masquerEnregistrement(champs, parcours);
  return Object.freeze({
    ...proprietes,
    nom: erreur.name,
    message: recopieCorps ? MARQUE_MASQUAGE : masquerTexte(erreur.message),
    ...(recopieCorps ? { body: MARQUE_MASQUAGE } : {}),
  });
}

function masquerEnregistrement(
  objet: Readonly<Record<string, unknown>>,
  parcours: Parcours,
): Readonly<Record<string, unknown>> {
  const copie: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(objet)) {
    copie[cle] = isChampSensible(cle)
      ? MARQUE_MASQUAGE
      : masquerValeur(valeur, enfant(parcours));
  }
  return Object.freeze(copie);
}

function masquerDate(valeur: Date): string {
  return Number.isNaN(valeur.getTime())
    ? "[Date invalide]"
    : valeur.toISOString();
}

function isBinaire(valeur: object): boolean {
  return ArrayBuffer.isView(valeur) || valeur instanceof ArrayBuffer;
}

function masquerInstance(valeur: object, parcours: Parcours): unknown {
  if (Array.isArray(valeur)) {
    return Object.freeze(
      valeur.map((element: unknown) =>
        masquerValeur(element, enfant(parcours)),
      ),
    );
  }
  if (valeur instanceof Error) {
    return masquerErreur(valeur, parcours);
  }
  if (valeur instanceof Date) {
    return masquerDate(valeur);
  }
  if (isBinaire(valeur)) {
    return "[Binaire]";
  }
  if (valeur instanceof Map) {
    const entrees = [...(valeur as Map<unknown, unknown>).entries()];
    return masquerEnregistrement(
      Object.fromEntries(entrees.map(([cle, v]) => [String(cle), v])),
      parcours,
    );
  }
  if (valeur instanceof Set) {
    return masquerValeur([...valeur], parcours);
  }
  return masquerEnregistrement(
    isEnregistrementSimple(valeur) ? valeur : { ...valeur },
    parcours,
  );
}

function masquerObjet(valeur: object, parcours: Parcours): unknown {
  if (parcours.vus.has(valeur)) {
    return "[Circulaire]";
  }
  parcours.vus.add(valeur);
  return masquerInstance(valeur, parcours);
}

function masquerValeur(valeur: unknown, parcours: Parcours): unknown {
  if (typeof valeur === "string") {
    return masquerTexte(valeur);
  }
  if (typeof valeur === "function" || typeof valeur === "symbol") {
    return `[${typeof valeur}]`;
  }
  if (typeof valeur === "bigint") {
    return valeur.toString();
  }
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (parcours.profondeur >= PROFONDEUR_MAX_MASQUAGE) {
    return "[Profondeur maximale]";
  }
  return masquerObjet(valeur, parcours);
}

/**
 * Renvoie une copie figée de la valeur dans laquelle chaque champ sensible
 * (à toute profondeur, tableaux et erreurs compris) est remplacé par
 * `MARQUE_MASQUAGE`. Les références circulaires et les profondeurs excessives
 * sont remplacées par un repère ; l'entrée n'est jamais modifiée.
 *
 * @param valeur - Champs ou valeur à journaliser.
 * @returns La copie masquée, sûre pour la journalisation.
 */
export function masquerChampsSensibles(valeur: unknown): unknown {
  return masquerValeur(valeur, { vus: new WeakSet<object>(), profondeur: 0 });
}

/**
 * Variante typée pour les champs structurés d'une entrée de journal.
 *
 * @param champs - Champs de l'entrée de journal.
 * @returns Les champs masqués.
 */
export function masquerChampsJournal(
  champs: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const vus = new WeakSet<object>([champs]);
  return masquerEnregistrement(champs, { vus, profondeur: 0 });
}
