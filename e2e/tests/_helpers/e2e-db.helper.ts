/**
 * Utilitaires de base de données pour les tests E2E Playwright sur Docker Compose :
 * nettoyage déterministe des comptes d'essai et amorçage idempotent des zones,
 * sources, sentiers pilotes, spots de pêche et séries météo de démonstration.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { BrowserContext } from "@playwright/test";
import pg from "pg";

const URL_BDD_E2E =
  process.env.E2E_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgres://meteosport:changeme@localhost:5432/meteosport";

const DOSSIER_COURANT = path.dirname(fileURLToPath(import.meta.url));
const CHEMIN_ZONES_GEOJSON = path.resolve(
  DOSSIER_COURANT,
  "../../../server/data/weather-zones.geojson",
);

interface ZoneFeature {
  readonly properties: {
    readonly identifiant: string;
    readonly nom: string;
    readonly type: string;
    readonly altitudeMin: number | null;
    readonly altitudeMax: number | null;
  };
  readonly geometry: unknown;
}

const JONCTIONS_DEMO = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    lon: 55.335,
    lat: -20.926,
    alt: 50,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    lon: 55.41,
    lat: -21.05,
    alt: 950,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    lon: 55.435,
    lat: -20.95,
    alt: 820,
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    lon: 55.456,
    lat: -20.995,
    alt: 2276,
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    lon: 55.475,
    lat: -21.135,
    alt: 1380,
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    lon: 55.479,
    lat: -21.098,
    alt: 3070,
  },
] as const;

const SENTIERS_DEMO = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    parcoursId: "30000000-0000-4000-8000-000000000001",
    parcoursNom: "La Possession → Mafate",
    nom: "La Possession → Mafate",
    cotation: "moyen",
    longueur: 12500,
    denivelePositif: 1100,
    deniveleNegatif: 200,
    jonctionDepart: "10000000-0000-4000-8000-000000000001",
    jonctionArrivee: "10000000-0000-4000-8000-000000000002",
    wkt: "LINESTRINGZ(55.335 -20.926 50, 55.372 -20.988 500, 55.410 -21.050 950)",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    parcoursId: "30000000-0000-4000-8000-000000000002",
    parcoursNom: "Roche Écrite",
    nom: "Le Brûlé → Roche Écrite",
    cotation: "moyen",
    longueur: 11000,
    denivelePositif: 1456,
    deniveleNegatif: 0,
    jonctionDepart: "10000000-0000-4000-8000-000000000003",
    jonctionArrivee: "10000000-0000-4000-8000-000000000004",
    wkt: "LINESTRINGZ(55.435 -20.950 820, 55.445 -20.972 1550, 55.456 -20.995 2276)",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    parcoursId: "30000000-0000-4000-8000-000000000003",
    parcoursNom: "Piton des Neiges",
    nom: "Cilaos → Piton des Neiges",
    cotation: "difficile",
    longueur: 13500,
    denivelePositif: 1690,
    deniveleNegatif: 0,
    jonctionDepart: "10000000-0000-4000-8000-000000000005",
    jonctionArrivee: "10000000-0000-4000-8000-000000000006",
    wkt: "LINESTRINGZ(55.475 -21.135 1380, 55.477 -21.116 2200, 55.479 -21.098 3070)",
  },
] as const;

const SPOTS_DEMO = [
  {
    id: "40000000-0000-4000-8000-000000000001",
    nom: "Boucan Canot",
    commune: "Saint-Paul",
    zoneId: "Z-OUEST-BAS",
    lon: 55.222,
    lat: -21.028,
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    nom: "Étang-Salé",
    commune: "Étang-Salé",
    zoneId: "Z-SUD-BAS",
    lon: 55.335,
    lat: -21.268,
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    nom: "Terre Sainte",
    commune: "Saint-Pierre",
    zoneId: "Z-SUD-BAS",
    lon: 55.485,
    lat: -21.345,
  },
  {
    id: "40000000-0000-4000-8000-000000000004",
    nom: "Saint-Benoît",
    commune: "Saint-Benoît",
    zoneId: "Z-EST-BAS",
    lon: 55.7,
    lat: -21.06,
  },
] as const;

async function avecClient<T>(
  action: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString: URL_BDD_E2E });
  await client.connect();
  try {
    return await action(client);
  } finally {
    await client.end();
  }
}

/**
 * Supprime de la base Docker les comptes dont l'e-mail figure dans `emails`,
 * ainsi que leurs sessions actives.
 */
export async function supprimerComptesTest(
  emails: readonly string[],
): Promise<void> {
  if (emails.length === 0) {
    return;
  }
  await avecClient(async (client) => {
    const res = await client.query<{ id: string }>(
      `SELECT id FROM compte WHERE lower(email) = ANY($1::text[])`,
      [emails.map((e) => e.toLowerCase())],
    );
    for (const ligne of res.rows) {
      await client.query(
        `DELETE FROM session
         WHERE sess->>'compteId' = $1
            OR sess->>'compte_id' = $1`,
        [ligne.id],
      );
      await client.query(`DELETE FROM compte WHERE id = $1`, [ligne.id]);
    }
  });
}

/**
 * Révoque toutes les sessions d'un compte donné dans la table `session`
 * (simule l'expiration/révocation côté serveur sur un second appareil).
 */
export async function revoquerSessionsCompte(email: string): Promise<void> {
  await avecClient(async (client) => {
    const res = await client.query<{ id: string }>(
      `SELECT id FROM compte WHERE lower(email) = $1`,
      [email.toLowerCase()],
    );
    const compteId = res.rows[0]?.id;
    if (!compteId) {
      return;
    }
    await client.query(
      `DELETE FROM session
       WHERE sess->>'compteId' = $1
          OR sess->>'compte_id' = $1`,
      [compteId],
    );
  });
}

/**
 * Garantit qu'un compte est fraîchement inscrit avec le mot de passe attendu,
 * sans fermer sa session si `conserverSession` vaut `true`.
 */
export async function reinitialiserEtInscrireCompte(
  context: BrowserContext,
  identifiant: string,
  motDePasse: string,
): Promise<void> {
  await supprimerComptesTest([identifiant]);
  const res = await context.request.post("/api/auth/inscription", {
    data: {
      identifiant,
      motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["trail", "peche"],
    },
  });
  if (!res.ok()) {
    throw new Error(
      `Inscription E2E échouée pour ${identifiant} (${res.status()})`,
    );
  }
}

/**
 * S'assure que le compte donné existe avec son mot de passe, puis ouvre une
 * session dans `context` via `POST /api/auth/connexion`.
 */
export async function connecterCompteDemo(
  context: BrowserContext,
  identifiant: string,
  motDePasse: string,
): Promise<void> {
  const login = await context.request.post("/api/auth/connexion", {
    data: { identifiant, motDePasse },
  });
  if (login.ok()) {
    return;
  }
  await reinitialiserEtInscrireCompte(context, identifiant, motDePasse);
}

/**
 * Amorçage idempotent des sources, zones météo, sentiers pilotes, parcours
 * pilotes, spots de pêche et prévisions / historiques de démonstration en BDD.
 */
export async function assurerReferentielsEtMeteoDemo(): Promise<void> {
  const brutGeojson = fs.readFileSync(CHEMIN_ZONES_GEOJSON, "utf8");
  const geojson = JSON.parse(brutGeojson) as {
    readonly features: readonly ZoneFeature[];
  };

  await avecClient(async (client) => {
    await client.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ('open-meteo-forecast', 'Open-Meteo', 'Prévisions horaires et pluies', 'Horaire', '10000/jour', 'CC BY 4.0', 'Référence'),
         ('open-meteo-marine', 'Open-Meteo', 'Données marines', 'Horaire', '10000/jour', 'CC BY 4.0', 'Référence'),
         ('meteo-france-vigilances', 'Météo-France', 'Vigilances', 'Horaire', 'Gratuit', 'Etalab 2.0', 'Officiel'),
         ('ref-etats-sentiers', 'ONF', 'État des sentiers', 'Quotidienne', 'Gratuit', 'Public', 'Officiel')
       ON CONFLICT (code_source) DO NOTHING`,
    );

    for (const feature of geojson.features) {
      await client.query(
        `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
         VALUES ($1, $2, $3, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)), $5, $6)
         ON CONFLICT (zone_id) DO UPDATE
           SET nom = EXCLUDED.nom,
               type_zone = EXCLUDED.type_zone,
               emprise = EXCLUDED.emprise,
               altitude_min = EXCLUDED.altitude_min,
               altitude_max = EXCLUDED.altitude_max`,
        [
          feature.properties.identifiant,
          feature.properties.nom,
          feature.properties.type,
          JSON.stringify(feature.geometry),
          feature.properties.altitudeMin,
          feature.properties.altitudeMax,
        ],
      );
    }

    for (const j of JONCTIONS_DEMO) {
      await client.query(
        `INSERT INTO point_jonction (id, position)
         VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326))
         ON CONFLICT (id) DO NOTHING`,
        [j.id, j.lon, j.lat, j.alt],
      );
    }

    for (const s of SENTIERS_DEMO) {
      await client.query(
        `INSERT INTO activite (id, type_activite, nom, maj_le)
         VALUES ($1, 'sentier', $2, NOW())
         ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom, maj_le = NOW()`,
        [s.id, s.nom],
      );
      await client.query(
        `INSERT INTO sentier (id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif)
         VALUES ($1, 'sentier', $2, ST_GeomFromText($3, 4326), $4, $5, $6)
         ON CONFLICT (id) DO UPDATE
           SET cotation = EXCLUDED.cotation,
               trace = EXCLUDED.trace,
               longueur = EXCLUDED.longueur,
               denivele_positif = EXCLUDED.denivele_positif,
               denivele_negatif = EXCLUDED.denivele_negatif`,
        [
          s.id,
          s.cotation,
          s.wkt,
          s.longueur,
          s.denivelePositif,
          s.deniveleNegatif,
        ],
      );
      await client.query(
        `INSERT INTO jonction_sentier (jonction_id, sentier_id)
         VALUES ($1, $3), ($2, $3)
         ON CONFLICT DO NOTHING`,
        [s.jonctionDepart, s.jonctionArrivee, s.id],
      );
      await client.query(
        `INSERT INTO parcours_pilote (id, nom)
         VALUES ($1, $2)
         ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
        [s.parcoursId, s.parcoursNom],
      );
      await client.query(
        `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
         VALUES ($1, 1, $2)
         ON CONFLICT (parcours_id, ordre) DO UPDATE SET sentier_id = EXCLUDED.sentier_id`,
        [s.parcoursId, s.id],
      );
      await client.query(
        `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le, nature_date)
         VALUES ($1, 'ref-etats-sentiers', 'ouvert', NOW(), 'producteur')
         ON CONFLICT (sentier_id, source) DO UPDATE SET etat = 'ouvert', maj_le = NOW()`,
        [s.id],
      );
    }

    for (const sp of SPOTS_DEMO) {
      await client.query(
        `INSERT INTO activite (id, type_activite, nom, maj_le)
         VALUES ($1, 'spot_peche', $2, NOW())
         ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom, maj_le = NOW()`,
        [sp.id, sp.nom],
      );
      await client.query(
        `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
         VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), $4, $5)
         ON CONFLICT (id) DO UPDATE
           SET position = EXCLUDED.position,
               commune = EXCLUDED.commune,
               secteur_pluie_zone_id = EXCLUDED.secteur_pluie_zone_id`,
        [sp.id, sp.lon, sp.lat, sp.commune, sp.zoneId],
      );
    }

    await client.query(
      `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le, nature_date)
       SELECT z.zone_id,
              date_trunc('hour', NOW()) + (h || ' hours')::interval,
              t.type_donnee,
              t.valeur,
              'open-meteo-forecast',
              NOW(),
              'producteur'
       FROM zone_meteo z
       CROSS JOIN generate_series(-2, 72) AS h
       CROSS JOIN (VALUES
         ('pluie'::varchar, 0.0::numeric),
         ('vent'::varchar, 10.0::numeric),
         ('rafales'::varchar, 15.0::numeric),
         ('temperature'::varchar, 22.0::numeric),
         ('ensoleillement'::varchar, 600.0::numeric)
       ) AS t(type_donnee, valeur)
       ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
         SET valeur = EXCLUDED.valeur, maj_le = NOW()`,
    );

    await client.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le, nature_date)
       SELECT z.zone_id,
              date_trunc('hour', NOW()) - (h || ' hours')::interval,
              0.0,
              'open-meteo-forecast',
              NOW(),
              'producteur'
       FROM zone_meteo z
       CROSS JOIN generate_series(0, 48) AS h
       ON CONFLICT (zone_id, creneau) DO UPDATE
         SET hauteur = 0.0, maj_le = NOW()`,
    );

    await client.query(
      `INSERT INTO donnees_marines (spot_id, creneau, houle, vent, hauteur_maree, source, maj_le, nature_date)
       SELECT sp.id,
              date_trunc('hour', NOW()) + (h || ' hours')::interval,
              1.0,
              10.0,
              0.5,
              'open-meteo-marine',
              NOW(),
              'producteur'
       FROM spot_peche sp
       CROSS JOIN generate_series(-2, 48) AS h
       ON CONFLICT (spot_id, creneau) DO UPDATE
         SET houle = 1.0, vent = 10.0, hauteur_maree = 0.5, maj_le = NOW()`,
    );

    await client.query(
      `INSERT INTO vigilance (id, zone_id, niveau, debut, fin, source, maj_le, nature_date)
       SELECT (substr(md5(z.zone_id), 1, 8) || '-' ||
               substr(md5(z.zone_id), 9, 4) || '-4' ||
               substr(md5(z.zone_id), 14, 3) || '-8' ||
               substr(md5(z.zone_id), 18, 3) || '-' ||
               substr(md5(z.zone_id), 21, 12))::uuid,
              z.zone_id,
              'vert',
              NOW() - interval '1 hour',
              NOW() + interval '24 hours',
              'meteo-france-vigilances',
              NOW(),
              'producteur'
       FROM zone_meteo z
       ON CONFLICT (id) DO UPDATE
         SET niveau = 'vert', debut = NOW() - interval '1 hour', fin = NOW() + interval '24 hours', maj_le = NOW()`,
    );
  });
}
