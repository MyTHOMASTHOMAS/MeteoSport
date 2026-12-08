/**
 * [WEB-PG-006] Accueil connecté « Aujourd'hui » : comparateur trail / pêche du
 * jour même (`SPEC-COMP-01..03`, `SPEC-ARCH-06`, `R-12`, `R-18`, `R-19`,
 * `ADR-006`, `ADR-008`, `ECR-TRANS-01`, `CASE-ARCH-20`).
 *
 * @packageDocumentation
 */
import { EMPRISE_REUNION } from '@meteosport/shared/constants/territory.constants.js';
import type { DemandeComparateur } from '@meteosport/shared/types/comparator.types.js';
import { jourReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { formaterJourFr } from '@meteosport/shared/utils/display-rounding.utils.js';
import { type FormEvent, type JSX, useState } from 'react';

import { ComparatorResult } from '../components/features/comp/comparator-result.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Card } from '../components/ui/card.js';
import { Loader } from '../components/ui/loader.js';
import { TextField } from '../components/ui/text-field.js';
import { useComparator } from '../hooks/use-comparator.hook.js';
import styles from './pages.module.css';

interface ErreursFormulaireComparateur {
  readonly latitude?: string;
  readonly longitude?: string;
  readonly dureeMinutes?: string;
  readonly heureDebut?: string;
}

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;
const DUREE_MAX_MINUTES = 24 * 60;

/** @complexityExemption Validation conjointe des champs latitude, longitude, durée et heure de début */
function validerFormulaire(
  latitudeBrute: string,
  longitudeBrute: string,
  dureeBrute: string,
  heureBrute: string,
): {
  readonly erreurs: ErreursFormulaireComparateur;
  readonly demande: DemandeComparateur | null;
} {
  const erreurs: Record<string, string> = {};
  const lat = Number(latitudeBrute.replace(',', '.'));
  const lon = Number(longitudeBrute.replace(',', '.'));
  const duree = Number(dureeBrute);

  if (!Number.isFinite(lat) || lat < EMPRISE_REUNION.sud || lat > EMPRISE_REUNION.nord) {
    erreurs.latitude = 'Latitude hors de La Réunion.';
  }
  if (!Number.isFinite(lon) || lon < EMPRISE_REUNION.ouest || lon > EMPRISE_REUNION.est) {
    erreurs.longitude = 'Longitude hors de La Réunion.';
  }
  if (!Number.isInteger(duree) || duree <= 0 || duree > DUREE_MAX_MINUTES) {
    erreurs.dureeMinutes = 'Durée entière entre 1 et 1440 minutes.';
  }

  const heurePropre = heureBrute.trim().replace('h', ':');
  let heureDebut: string | null = null;
  if (heurePropre.length > 0) {
    const match = MOTIF_HEURE.exec(heurePropre);
    if (!match) {
      erreurs.heureDebut = "Format d'heure invalide (HH:MM).";
    } else {
      heureDebut = `${match[1]}:${match[2]}`;
    }
  }

  if (Object.keys(erreurs).length > 0) {
    return { erreurs, demande: null };
  }

  return {
    erreurs: {},
    demande: {
      depart: {
        latitude: lat,
        longitude: lon,
        libelle: null,
      },
      dureeMinutes: duree,
      heureDebut,
    },
  };
}

/**
 * Écran d'accueil : « Que voulez-vous faire aujourd'hui ? ».
 *
 * @returns Élément page d'accueil JSX.
 */
export function HomePage(): JSX.Element {
  const { resultat, isChargement, erreur, comparer } = useComparator();
  const [latitude, setLatitude] = useState('-21.1151');
  const [longitude, setLongitude] = useState('55.5364');
  const [dureeMinutes, setDureeMinutes] = useState('120');
  const [heureDebut, setHeureDebut] = useState('');
  const [erreurs, setErreurs] = useState<ErreursFormulaireComparateur>({});

  const jourCourant = jourReunion(new Date());

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validation = validerFormulaire(latitude, longitude, dureeMinutes, heureDebut);
    setErreurs(validation.erreurs);
    if (!validation.demande) {
      return;
    }
    void comparer(validation.demande);
  }

  return (
    <section className={styles.page} aria-label="Comparateur trail et pêche">
      <header className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Que voulez-vous faire aujourd&apos;hui ?</h1>
        <p className={styles.pageSubtitle}>
          Comparez trail et pêche pour le {formaterJourFr(jourCourant)} : temps sur place, trajet en
          plus.
        </p>
      </header>

      <Card title="Paramètres de la sortie du jour">
        <form className={styles.stack} onSubmit={handleSubmit} noValidate>
          <TextField
            label="Latitude de départ"
            type="number"
            step="0.0001"
            value={latitude}
            onChange={setLatitude}
            error={erreurs.latitude}
            isRequired
          />
          <TextField
            label="Longitude de départ"
            type="number"
            step="0.0001"
            value={longitude}
            onChange={setLongitude}
            error={erreurs.longitude}
            isRequired
          />
          <TextField
            label="Temps disponible (minutes)"
            type="number"
            min={1}
            max={DUREE_MAX_MINUTES}
            value={dureeMinutes}
            onChange={setDureeMinutes}
            error={erreurs.dureeMinutes}
            isRequired
          />
          <TextField
            label="Heure de début (optionnelle, HH:MM)"
            type="text"
            placeholder="08:00"
            value={heureDebut}
            onChange={setHeureDebut}
            error={erreurs.heureDebut}
          />
          <div className={styles.actionsRow}>
            <Button type="submit" isDisabled={isChargement}>
              Comparer les activités
            </Button>
          </div>
        </form>
      </Card>

      {isChargement ? <Loader label="Comparaison en cours..." /> : null}

      {erreur ? <AlertBanner tone="danger">{erreur}</AlertBanner> : null}

      {resultat ? <ComparatorResult resultat={resultat} /> : null}
    </section>
  );
}
