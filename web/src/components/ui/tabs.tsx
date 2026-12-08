/**
 * [WEB-UI-013] Onglets / contrôle segmenté accessible (`SPEC-ARCH-06` AC-1).
 *
 * @packageDocumentation
 */
import { type JSX, type ReactNode, useId } from "react";

import styles from "./tabs.module.css";

/** Définition d'un onglet dans {@link Tabs}. */
export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly content: ReactNode;
}

/** Propriétés du composant {@link Tabs}. */
export interface TabsProps {
  readonly items: readonly TabItem[];
  readonly activeId: string;
  readonly onChange: (id: string) => void;
  readonly ariaLabel?: string;
}

/**
 * Contrôle par onglets accessible (`tablist`, `tab`, `tabpanel`) avec cibles de 44 px.
 *
 * @param props Propriétés des onglets.
 * @returns Élément onglets JSX.
 */
export function Tabs(props: TabsProps): JSX.Element {
  const baseId = useId();
  const activeTab =
    props.items.find((item) => item.id === props.activeId) ?? props.items[0];

  return (
    <div className={styles.container}>
      <div
        role="tablist"
        aria-label={props.ariaLabel}
        className={styles.tablist}
      >
        {props.items.map((item) => {
          const isSelected = activeTab?.id === item.id;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;
          return (
            <button
              key={item.id}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              className={[styles.tab, isSelected ? styles.tabActive : undefined]
                .filter((value): value is string => Boolean(value))
                .join(" ")}
              onClick={() => props.onChange(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeTab ? (
        <div
          id={`${baseId}-panel-${activeTab.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeTab.id}`}
        >
          {activeTab.content}
        </div>
      ) : null}
    </div>
  );
}
