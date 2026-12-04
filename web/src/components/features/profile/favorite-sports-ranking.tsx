/**
 * [WEB-FT-008] Classement ordonné des sports favoris depuis le profil
 * (`SPEC-AUTH-07`, `ECR-CPT-05`).
 *
 * @packageDocumentation
 */
import type { Activite } from "@meteosport/shared/constants/sport.constants.js";
import type { ClassementSports } from "@meteosport/shared/types/profile.types.js";
import { type JSX, useEffect, useState } from "react";

import { Button } from "../../ui/button.js";
import { SortableList, type SortableListItem } from "../../ui/sortable-list.js";
import styles from "./profile-features.module.css";

/** Propriétés du composant {@link FavoriteSportsRanking}. */
export interface FavoriteSportsRankingProps {
  /** Classement ordonné courant des sports favoris. */
  readonly classement: ClassementSports;
  /** Indique si une sauvegarde est en cours. */
  readonly isEnCours?: boolean;
  /** Action déclenchée pour enregistrer le nouvel ordre. */
  readonly onEnregistrer: (
    classement: ClassementSports,
  ) => Promise<void> | void;
}

const LIBELLES_SPORTS: Readonly<Record<Activite, string>> = Object.freeze({
  trail: "Trail",
  peche: "Pêche",
});

function versItems(classement: ClassementSports): readonly SortableListItem[] {
  return classement.map((id) => ({
    id,
    label: LIBELLES_SPORTS[id] ?? id,
  }));
}

/**
 * Permet de réordonner les sports favoris au toucher et d'enregistrer le classement.
 *
 * @param props Propriétés du classement des sports favoris.
 * @returns Élément de classement JSX.
 */
export function FavoriteSportsRanking(
  props: FavoriteSportsRankingProps,
): JSX.Element {
  const [items, setItems] = useState<readonly SortableListItem[]>(() =>
    versItems(props.classement),
  );

  useEffect(() => {
    setItems(versItems(props.classement));
  }, [props.classement]);

  function handleSave(): void {
    const ordre = items.map((item) => item.id) as ClassementSports;
    void props.onEnregistrer(ordre);
  }

  return (
    <div className={styles.section}>
      <SortableList
        items={items}
        ariaLabel="Classement des sports favoris"
        onChange={setItems}
      />
      <div className={styles.actions}>
        <Button
          variant="secondary"
          isDisabled={props.isEnCours ?? false}
          onClick={handleSave}
        >
          Enregistrer le classement
        </Button>
      </div>
    </div>
  );
}
