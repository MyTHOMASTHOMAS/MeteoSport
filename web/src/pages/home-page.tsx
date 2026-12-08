/**
 * [WEB-PG-006] Accueil connecté « Aujourd'hui » : comparateur trail / pêche du
 * jour même (`SPEC-COMP-01..03`, `SPEC-ARCH-06`, `R-12`, `R-18`, `R-19`,
 * `ADR-006`, `ADR-008`, `ECR-TRANS-01`, `CASE-ARCH-20`).
 *
 * @packageDocumentation
 */
import { jourReunion } from '@meteosport/shared/utils/datetime.utils.js';
import { formaterJourFr } from '@meteosport/shared/utils/display-rounding.utils.js';
import { type FormEvent, type JSX, useState } from 'react';

import { ComparatorResult } from '../components/features/comp/comparator-result.js';
import { AlertBanner } from '../components/ui/alert-banner.js';
import { Button } from '../components/ui/button.js';
import { Card } from '../components/ui/card.js';
import { Loader } from '../components/ui/loader.js';
import {
  DurationField,
  LIEU_PAR_DEFAUT,
  type LieuDepart,
  PlaceField,
} from '../components/ui/place-field.js';
import { TextField } from '../components/ui/text-field.js';
import { useComparator } from '../hooks/use-comparator.hook.js';
import styles from './pages.module.css';

const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;
const DUREE_PAR_DEFAUT = 120;

/** Heure de début saisie : `null` si vide, `undefined` si mal formée. */
function lireHeure(brute: string): string | null | undefined {
  const propre = brute.trim().replace('h', ':');
  if (propre.length === 0) {
    return null;
  }
  const match = MOTIF_HEURE.exec(propre);
  return match ? `${match[1]}:${match[2]}` : undefined;
}

/**
 * Écran d'accueil : « Que voulez-vous faire aujourd'hui ? ».
 *
 * @returns Élément page d'accueil JSX.
 */
export function HomePage(): JSX.Element {
  const { resultat, isChargement, erreur, comparer } = useComparator();
  const [lieu, setLieu] = useState<LieuDepart>(LIEU_PAR_DEFAUT);
  const [dureeMinutes, setDureeMinutes] = useState(DUREE_PAR_DEFAUT);
  const [heureDebut, setHeureDebut] = useState('');
  const [erreurHeure, setErreurHeure] = useState<string>();

  const jourCourant = jourReunion(new Date());

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const heure = lireHeure(heureDebut);
    setErreurHeure(heure === undefined ? "Format d'heure invalide (HH:MM)." : undefined);
    if (heure === undefined) {
      return;
    }
    void comparer({ depart: lieu, dureeMinutes, heureDebut: heure });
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
          <PlaceField value={lieu} onChange={setLieu} />
          <DurationField value={dureeMinutes} onChange={setDureeMinutes} />
          <TextField
            label="Heure de début (optionnelle, HH:MM)"
            type="text"
            placeholder="08:00"
            value={heureDebut}
            onChange={setHeureDebut}
            error={erreurHeure}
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
