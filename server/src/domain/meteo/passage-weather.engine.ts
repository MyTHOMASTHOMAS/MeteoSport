/**
 * [SRV-DOM-013] Météo de chaque tronçon à son heure de passage, aller et
 * retour séparés, avec date et fraîcheur (`SPEC-METEO-04`, `R-03`, `ADR-007`,
 * `ADR-008`). Sous-découpage par créneau horaire (AC-5 / A-10) ; fin exclue
 * (`P-9`). Horloge et seuils injectés.
 *
 * @packageDocumentation
 */
import { parserMs } from "./forecast-window-creneau.helper.js";
import {
  resoudrePartiePassage,
  type ContexteMeteoPassage,
  type MeteoPartiePassage,
} from "./passage-weather-resolve.helper.js";
import {
  decouperPassageParCreneaux,
  repartirLongueurs,
} from "./passage-weather-split.helper.js";

export type {
  ContexteMeteoPassage,
  MesuresPassage,
  MeteoPartiePassage,
  PaquetZonePassage,
} from "./passage-weather.types.js";

/**
 * Calcule la météo au passage : une partie par créneau parcouru.
 *
 * Un seul créneau ⇒ objet unique (compat. `CASE-METEO-16..18`) ; plusieurs
 * ⇒ tableau de parties (`CASE-METEO-34`).
 *
 * @param contexte - Zone, plage de passage, prévisions et horloge.
 * @returns Partie unique ou liste de parties.
 * @throws {RangeError} Si les bornes ou l'instant sont invalides.
 */
export function calculerMeteoAuPassage(
  contexte: Readonly<ContexteMeteoPassage>,
): MeteoPartiePassage | readonly MeteoPartiePassage[] {
  const debutMs = parserMs(contexte.heurePassageDebut);
  const finMs = parserMs(contexte.heurePassageFin);
  const instantMs = parserMs(contexte.instant);
  if (debutMs === null || finMs === null || instantMs === null) {
    throw new RangeError(
      "instants de passage / horloge : dates valides attendues",
    );
  }
  const plages = decouperPassageParCreneaux(debutMs, finMs);
  const longueurs = repartirLongueurs(plages, contexte.longueurKm);
  const parties = plages.map((plage, i) =>
    resoudrePartiePassage(contexte, plage, longueurs?.[i], instantMs),
  );
  if (parties.length === 1) {
    return parties[0]!;
  }
  return Object.freeze(parties);
}
