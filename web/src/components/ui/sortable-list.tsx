/**
 * [WEB-UI-011] Liste réordonnable au toucher par boutons monter / descendre
 * (`SPEC-ARCH-06` AC-1, `REQ-101`).
 *
 * @packageDocumentation
 */
import type { JSX } from "react";

import styles from "./sortable-list.module.css";

/** Élément réordonnable d'une {@link SortableList}. */
export interface SortableListItem {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

/** Propriétés du composant {@link SortableList}. */
export interface SortableListProps {
  readonly items: readonly SortableListItem[];
  readonly onChange: (nextItems: readonly SortableListItem[]) => void;
  readonly ariaLabel?: string;
}

function swapItems(
  items: readonly SortableListItem[],
  indexA: number,
  indexB: number,
): readonly SortableListItem[] {
  const itemA = items[indexA];
  const itemB = items[indexB];
  if (!itemA || !itemB) {
    return items;
  }
  return items.map((item, idx) => {
    if (idx === indexA) {
      return itemB;
    }
    if (idx === indexB) {
      return itemA;
    }
    return item;
  });
}

/**
 * Liste ordonnée manipulable au toucher via des boutons monter / descendre (>= 44 px).
 *
 * @param props Propriétés de la liste réordonnable.
 * @returns Élément liste JSX.
 */
export function SortableList(props: SortableListProps): JSX.Element {
  return (
    <ol className={styles.list} aria-label={props.ariaLabel}>
      {props.items.map((item, index) => {
        const isFirst = index === 0;
        const isLast = index === props.items.length - 1;
        return (
          <li key={item.id} className={styles.item}>
            <div className={styles.meta}>
              <span className={styles.rank}>{index + 1}</span>
              <div className={styles.text}>
                <span className={styles.label}>{item.label}</span>
                {item.description ? (
                  <span className={styles.description}>{item.description}</span>
                ) : null}
              </div>
            </div>
            <div className={styles.controls}>
              <button
                type="button"
                className={styles.moveButton}
                disabled={isFirst}
                aria-label={`Monter ${item.label}`}
                onClick={() =>
                  props.onChange(swapItems(props.items, index, index - 1))
                }
              >
                ↑
              </button>
              <button
                type="button"
                className={styles.moveButton}
                disabled={isLast}
                aria-label={`Descendre ${item.label}`}
                onClick={() =>
                  props.onChange(swapItems(props.items, index, index + 1))
                }
              >
                ↓
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
