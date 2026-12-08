/**
 * [SRV-CTL-004] Contrôleur de recherche d'itinéraire trail, suggestion par
 * distance ou niveau, ajustement du trajet choisi et trajet conseillé
 * (`SPEC-TRAIL-01..07`, `ADR-007`, `ADR-008`, `ADR-010`).
 *
 * Chaque requête mémorise la dernière recherche en session et retire un
 * éventuel tracé GPX précédemment validé (`ADR-010` point 2).
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import {
  schemaCriteresRecherche,
  schemaDemandeAjustement,
  schemaDemandeSuggestion,
  schemaDemandeTrajetConseille,
} from "@meteosport/shared/schemas/trail-search.schema.js";
import type { Itineraire } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

import type { ServiceProfil } from "../services/auth/profile.service.js";
import type { DerniereRechercheSession } from "../services/gpx/track-validation.service.js";
import { fusionnerRechercheTrajetConseille } from "../services/gpx/track-search-session.service.js";
import type { ServiceTrajetConseille } from "../services/trail/advised-route.service.js";
import type { ServiceSuggestionTrace } from "../services/trail/route-suggestion.service.js";
import type { ServiceRechercheTrail } from "../services/trail/trail-search.service.js";
import { formaterMotifZod } from "../utils/zod-error.utils.js";
import { ErreurRequeteInvalide } from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur de recherche trail (`SRV-CTL-004`). */
export interface DependancesControleurRechercheTrail {
  /** Service de recherche départ → arrivée et d'ajustement. */
  readonly serviceRechercheTrail: Pick<
    ServiceRechercheTrail,
    "rechercher" | "ajuster"
  >;
  /** Service de suggestion par distance ou niveau. */
  readonly serviceSuggestionTrace: Pick<ServiceSuggestionTrace, "suggerer">;
  /** Service de trajet conseillé sur le panel pilote. */
  readonly serviceTrajetConseille: Pick<ServiceTrajetConseille, "recommander">;
  /** Service de profil optionnel pour personnaliser les calculs de forme. */
  readonly serviceProfil?: Pick<ServiceProfil, "lireProfil">;
}

/** Gestionnaires Express exposés par le contrôleur de recherche trail. */
export interface ControleurRechercheTrail {
  /** `POST /api/trail/recherche` — recherche d'itinéraire départ → arrivée. */
  readonly rechercher: RequestHandler;
  /** `POST /api/trail/suggestion` — suggestion par distance ou niveau. */
  readonly suggerer: RequestHandler;
  /** `POST /api/trail/ajustement` — remplacement d'un sentier du trajet. */
  readonly ajuster: RequestHandler;
  /** `POST /api/trail/trajet-conseille` — trajet conseillé sur le panel pilote. */
  readonly recommanderTrajetConseille: RequestHandler;
}

/**
 * Extrait l'identifiant du compte depuis la session si présent.
 *
 * @param req - Requête Express.
 * @returns Identifiant du compte ou `null`.
 */
function extraireCompteIdSession(req: Request): string | null {
  const sessionObjet: unknown = req.session;
  if (sessionObjet === null || typeof sessionObjet !== "object") {
    return null;
  }
  const valeur: unknown = Reflect.get(sessionObjet, "compteId");
  return typeof valeur === "string" && valeur.length > 0 ? valeur : null;
}

/**
 * Lit les données de forme physique du compte connecté si le service est injecté.
 *
 * @param req - Requête Express.
 * @param serviceProfil - Service de lecture de profil optionnel.
 * @returns Objet profil ou `undefined`.
 */
async function lireProfilSession(
  req: Request,
  serviceProfil?: Pick<ServiceProfil, "lireProfil">,
): Promise<Readonly<Record<string, unknown>> | undefined> {
  if (!serviceProfil) {
    return undefined;
  }
  const compteId = extraireCompteIdSession(req);
  if (compteId === null) {
    return undefined;
  }
  const profil = await serviceProfil.lireProfil(compteId);
  return Object.freeze({
    age: profil.age,
    poids: profil.poids,
    taille: profil.taille,
    vma: profil.vma,
  });
}

/**
 * Enregistre la dernière recherche en session et purge tout tracé GPX validé.
 *
 * @param req - Requête Express.
 * @param derniereRecherche - Contexte de recherche à mémoriser pour validation GPX.
 */
function memoriserRechercheEtPurgerTraceValide(
  req: Request,
  derniereRecherche: DerniereRechercheSession,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const sessionCourante: unknown = req.session;
    if (sessionCourante === null || typeof sessionCourante !== "object") {
      resolve();
      return;
    }

    Reflect.deleteProperty(sessionCourante, "traceValide");
    Reflect.deleteProperty(sessionCourante, "contexteValidationGpx");
    Reflect.set(sessionCourante, "derniereRecherche", derniereRecherche);

    const methodeSave: unknown = Reflect.get(sessionCourante, "save");
    if (typeof methodeSave !== "function") {
      resolve();
      return;
    }

    req.session.save((erreur: unknown) => {
      if (erreur !== undefined && erreur !== null) {
        reject(
          erreur instanceof Error
            ? erreur
            : new Error("Impossible d'enregistrer la session."),
        );
        return;
      }
      resolve();
    });
  });
}

/**
 * Construit l'objet `DerniereRechercheSession` à partir d'un itinéraire calculé.
 *
 * @param criteres - Critères de la demande validée.
 * @param itineraire - Itinéraire renvoyé par le service trail.
 * @param profil - Profil de forme utilisé pour le calcul.
 * @returns Contexte mémorisable en session.
 */
function construireDerniereRecherche(
  criteres: CriteresRecherche | Readonly<Record<string, unknown>>,
  itineraire: Itineraire,
  profil?: Readonly<Record<string, unknown>>,
): DerniereRechercheSession {
  return Object.freeze({
    criteres,
    heureDepartIso: itineraire.heureDepart,
    trajetChoisi: itineraire.trajetChoisi,
    trajetConseille: itineraire.trajetConseille,
    parcoursProche: itineraire.parcoursProche,
    profil: profil ?? null,
  });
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
 * Crée le contrôleur de recherche trail (`SRV-CTL-004`).
 *
 * @param dependances - Services trail et service profil optionnel.
 * @returns Les gestionnaires Express du contrôleur trail.
 */
export function creerControleurRechercheTrail(
  dependances: DependancesControleurRechercheTrail,
): ControleurRechercheTrail {
  const {
    serviceRechercheTrail,
    serviceSuggestionTrace,
    serviceTrajetConseille,
    serviceProfil,
  } = dependances;

  const rechercher = envelopperAsync(async (req, res) => {
    const corps = schemaCriteresRecherche.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(formaterMotifZod(corps.error));
    }
    const profil = await lireProfilSession(req, serviceProfil);
    const itineraire = await serviceRechercheTrail.rechercher(corps.data, {
      profil,
    });
    await memoriserRechercheEtPurgerTraceValide(
      req,
      construireDerniereRecherche(corps.data, itineraire, profil),
    );
    res.status(200).json(itineraire);
  });

  const suggerer = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeSuggestion.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(formaterMotifZod(corps.error));
    }
    const profil = await lireProfilSession(req, serviceProfil);
    const itineraire = await serviceSuggestionTrace.suggerer(corps.data, {
      profil,
    });
    await memoriserRechercheEtPurgerTraceValide(
      req,
      construireDerniereRecherche(corps.data, itineraire, profil),
    );
    res.status(200).json(itineraire);
  });

  const ajuster = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeAjustement.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(formaterMotifZod(corps.error));
    }
    const profil = await lireProfilSession(req, serviceProfil);
    const itineraire = await serviceRechercheTrail.ajuster(corps.data, {
      profil,
    });
    await memoriserRechercheEtPurgerTraceValide(
      req,
      construireDerniereRecherche(corps.data, itineraire, profil),
    );
    res.status(200).json(itineraire);
  });

  const recommanderTrajetConseille = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeTrajetConseille.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(formaterMotifZod(corps.error));
    }
    const profil = await lireProfilSession(req, serviceProfil);
    const dataConseil = corps.data as CriteresRecherche & {
      readonly sentierRemplaceId?: string;
      readonly sentierRemplacantId?: string;
    };
    let trajetReference = null;
    if (
      dataConseil.sentierRemplaceId !== undefined &&
      dataConseil.sentierRemplacantId !== undefined
    ) {
      const ajuste = await serviceRechercheTrail.ajuster(
        {
          criteres: dataConseil,
          sentierRemplaceId: dataConseil.sentierRemplaceId,
          sentierRemplacantId: dataConseil.sentierRemplacantId,
        },
        { profil },
      );
      trajetReference = ajuste.trajetChoisi;
    }
    const itineraire = await serviceTrajetConseille.recommander(dataConseil, {
      profil,
      trajetReference,
    });
    const precedente: unknown = Reflect.get(req.session, "derniereRecherche");
    await memoriserRechercheEtPurgerTraceValide(
      req,
      fusionnerRechercheTrajetConseille(
        precedente as DerniereRechercheSession | undefined,
        construireDerniereRecherche(dataConseil, itineraire, profil),
      ),
    );
    if (itineraire.trajetConseille === null && !itineraire.trajetChoisi) {
      res.status(200).json({
        message:
          itineraire.messageTrajetConseille ??
          "Le trajet demandé est praticable.",
        trajetConseille: null,
      });
      return;
    }
    res.status(200).json(itineraire);
  });

  return Object.freeze({
    rechercher,
    suggerer,
    ajuster,
    recommanderTrajetConseille,
  });
}
