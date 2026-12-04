/**
 * Aligne l'échéance des sessions stockées sur l'horloge de test
 * (`ADR-011` point 6) : `expire = dernière activité + durée d'inactivité`,
 * sans supprimer aucune ligne. Nécessaire quand l'horloge applicative est
 * pilotée alors que PostgreSQL date les sessions avec son horloge réelle.
 */
import type { ExecuteurTest } from "./base-test.js";

/** Instant de dernière activité et durée d'inactivité autorisée. */
export interface OptionsAlignementSessions {
  readonly maintenant: Date;
  readonly dureeMs: number;
}

/**
 * Fixe l'échéance de toutes les sessions à `maintenant + dureeMs`.
 *
 * @param accesBdd - Accès à la base de test.
 * @param options - Dernière activité et durée.
 * @returns Promesse résolue après mise à jour.
 */
export async function alignerExpirationSessions(
  accesBdd: ExecuteurTest,
  options: OptionsAlignementSessions,
): Promise<void> {
  const echeanceMs = options.maintenant.getTime() + options.dureeMs;
  await accesBdd.query(
    `UPDATE session
        SET expire = to_timestamp($1::double precision / 1000) AT TIME ZONE 'UTC',
            sess = jsonb_set(sess::jsonb, '{cookie,expires}', to_jsonb($2::text))::json`,
    [echeanceMs, new Date(echeanceMs).toISOString()],
  );
}
