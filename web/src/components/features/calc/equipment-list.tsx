/**
 * [WEB-FT-019] Liste d'équipement proposé et motifs par zone et heure de passage
 * (`SPEC-CALC-04`).
 *
 * @packageDocumentation
 */
import type {
  Equipement,
  MotifEquipement,
} from "@meteosport/shared/types/assessment.types.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";
import type { JSX } from "react";

import { AlertBanner } from "../../ui/alert-banner.js";
import { Card } from "../../ui/card.js";
import { EmptyState } from "../../ui/empty-state.js";
import styles from "./calc-features.module.css";

/** Propriétés du composant {@link EquipmentList}. */
export interface EquipmentListProps {
  /** Liste d'équipement et zones sans prévision. */
  readonly equipement: Equipement;
}

function formaterMotif(motif: MotifEquipement): string {
  const date = new Date(motif.heurePassage);
  const heure = Number.isNaN(date.getTime())
    ? motif.heurePassage
    : `${String(versFuseauReunion(date).heure).padStart(2, "0")}:${String(versFuseauReunion(date).minute).padStart(2, "0")}`;
  return `${motif.condition} — ${motif.nomZone} (${motif.sens} à ${heure})`;
}

/**
 * Affiche l'équipement conseillé pour la sortie ainsi que les motifs associés.
 *
 * @param props Propriétés de la liste d'équipement.
 * @returns Élément carte JSX.
 */
export function EquipmentList(props: EquipmentListProps): JSX.Element {
  const { equipement } = props;

  return (
    <Card title="Équipement recommandé">
      <div className={styles.section} data-testid="equipment-list">
        {equipement.zonesSansPrevision.length > 0 ? (
          <AlertBanner tone="warning">
            Prévision manquante pour :{" "}
            {equipement.zonesSansPrevision.join(", ")}.
          </AlertBanner>
        ) : null}

        {equipement.elements.length === 0 ? (
          <EmptyState
            title="Aucun équipement spécifique"
            message="Les conditions prévues ne nécessitent pas d'équipement particulier supplémentaire."
          />
        ) : (
          <ul className={styles.list}>
            {equipement.elements.map((item) => (
              <li key={item.code} className={styles.listItem}>
                <p className={styles.itemTitle}>{item.libelle}</p>
                <p className={styles.metaText}>
                  {item.motifs.map(formaterMotif).join(" ; ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
