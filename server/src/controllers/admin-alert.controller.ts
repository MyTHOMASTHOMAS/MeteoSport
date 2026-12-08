/**
 * [SRV-CTL-011] Contrôleur d'administration des alertes génériques
 * (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`, `REQ-022`, `R-11`, `ADR-004`) : liste,
 * création, modification et retrait des alertes rattachées aux sentiers et
 * spots de pêche.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { schemaUuid } from '@meteosport/shared/schemas/common.schema.js';

import type { ServiceAlertes } from '../services/admin/alert.service.js';
import { ErreurRequeteInvalide } from '../utils/app-error.utils.js';

/** Dépendances injectées du contrôleur d'administration des alertes. */
export interface DependancesControleurAdminAlerte {
  /** Service métier de gestion des alertes. */
  readonly serviceAlertes: Pick<
    ServiceAlertes,
    'listerAlertes' | 'creerAlerte' | 'modifierAlerte' | 'retirerAlerte'
  >;
}

/** Gestionnaires Express exposés par le contrôleur d'alertes admin. */
export interface ControleurAdminAlerte {
  /** `GET /api/admin/alertes` — liste toutes les alertes avec leur état. */
  readonly listerAlertes: RequestHandler;
  /** `POST /api/admin/alertes` — crée une alerte rattachée à des activités. */
  readonly creerAlerte: RequestHandler;
  /** `PUT /api/admin/alertes/:id` — modifie une alerte et ses rattachements. */
  readonly modifierAlerte: RequestHandler;
  /** `DELETE /api/admin/alertes/:id` — retire explicitement une alerte. */
  readonly retirerAlerte: RequestHandler;
}

/**
 * Valide le paramètre de chemin `:id` comme UUID d'alerte.
 *
 * @param req - Requête Express.
 * @returns L'UUID validé de l'alerte.
 * @throws {ErreurRequeteInvalide} Si l'identifiant est absent ou mal formé (`400`).
 */
function extraireAlerteId(req: Request): string {
  const brut: unknown = Reflect.get(req.params, 'id');
  const analyse = schemaUuid.safeParse(brut);
  if (!analyse.success) {
    throw new ErreurRequeteInvalide("L'identifiant de l'alerte est invalide.");
  }
  return analyse.data;
}

/**
 * Assemble le texte unique `contenu` à partir de `titre` et `texte` éventuels.
 *
 * @param titre - Titre optionnel de l'alerte.
 * @param texte - Texte optionnel de l'alerte.
 * @returns Chaîne normalisée pour `schemaDemandeAlerte.contenu`.
 */
function composerContenuDepuisTitreEtTexte(
  titre: string | undefined,
  texte: string | undefined,
): string {
  const titrePropre = titre?.trim() ?? '';
  const textePropre = texte?.trim() ?? '';
  if (titrePropre.length === 0) {
    return textePropre;
  }
  if (textePropre.length === 0) {
    return titrePropre;
  }
  if (textePropre.toLowerCase().includes(titrePropre.toLowerCase())) {
    return textePropre;
  }
  return `${titrePropre} — ${textePropre}`;
}

/**
 * Vérifie si un objet brut porte `{ titre, texte }` sans `contenu`.
 *
 * @param brut - Objet candidat.
 * @returns `true` si la normalisation `{ titre, texte } -> { contenu }` s'applique.
 */
function shouldNormaliserTitreEtTexte(brut: object): boolean {
  const contenu: unknown = Reflect.get(brut, 'contenu');
  if (contenu !== undefined) {
    return false;
  }
  const titre: unknown = Reflect.get(brut, 'titre');
  const texte: unknown = Reflect.get(brut, 'texte');
  if (titre === undefined && texte === undefined) {
    return false;
  }
  const titreValide = titre === undefined || typeof titre === 'string';
  const texteValide = texte === undefined || typeof texte === 'string';
  return titreValide && texteValide;
}

/**
 * Normalise une demande portant `{ titre, texte }` sans `contenu` vers la
 * forme canonique `{ contenu }` attendue par `schemaDemandeAlerte` (`.strict()`),
 * tout en conservant toute autre clé inconnue afin qu'elle soit rejetée (`400`).
 *
 * @param brut - Corps JSON brut de la requête.
 * @returns Le corps normalisé prêt pour `ServiceAlertes`.
 */
function normaliserDemandeAlerte(brut: unknown): unknown {
  if (brut === null || typeof brut !== 'object' || Array.isArray(brut)) {
    return brut;
  }
  if (!shouldNormaliserTitreEtTexte(brut)) {
    return brut;
  }
  const titre = Reflect.get(brut, 'titre') as string | undefined;
  const texte = Reflect.get(brut, 'texte') as string | undefined;
  const copie: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(brut)) {
    if (cle !== 'titre' && cle !== 'texte') {
      copie[cle] = valeur;
    }
  }
  copie['contenu'] = composerContenuDepuisTitreEtTexte(titre, texte);
  return Object.freeze(copie);
}

/**
 * Enveloppe un gestionnaire asynchrone afin de transmettre tout rejet à `next`.
 *
 * @param gestionnaire - Fonction asynchrone Express.
 * @returns Un `RequestHandler` synchrone conforme à ESLint `no-misused-promises`.
 */
function envelopperAsync(
  gestionnaire: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    void gestionnaire(req, res).catch(next);
  };
}

/**
 * Crée le contrôleur `/api/admin/alertes` (`SRV-CTL-011`).
 *
 * @param dependances - Service de gestion des alertes injecté.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurAdminAlerte(
  dependances: DependancesControleurAdminAlerte,
): ControleurAdminAlerte {
  const { serviceAlertes } = dependances;

  const listerAlertes = envelopperAsync(async (_req, res) => {
    const alertes = await serviceAlertes.listerAlertes();
    res.status(200).json({ alertes });
  });

  const creerAlerte = envelopperAsync(async (req, res) => {
    const demande = normaliserDemandeAlerte(req.body as unknown);
    const alerte = await serviceAlertes.creerAlerte(demande);
    res.status(201).json(alerte);
  });

  const modifierAlerte = envelopperAsync(async (req, res) => {
    const alerteId = extraireAlerteId(req);
    const demande = normaliserDemandeAlerte(req.body as unknown);
    const alerte = await serviceAlertes.modifierAlerte(alerteId, demande);
    res.status(200).json(alerte);
  });

  const retirerAlerte = envelopperAsync(async (req, res) => {
    const alerteId = extraireAlerteId(req);
    await serviceAlertes.retirerAlerte(alerteId);
    res.status(200).json({ retire: true, id: alerteId });
  });

  return Object.freeze({
    listerAlertes,
    creerAlerte,
    modifierAlerte,
    retirerAlerte,
  });
}
