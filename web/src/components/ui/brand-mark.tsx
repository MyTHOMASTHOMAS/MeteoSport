/**
 * @pendingAudit Logo de l'application, même dessin que l'icône installée.
 *
 * @packageDocumentation
 */
import type { JSX } from 'react';

/**
 * Logo décoratif placé à côté du nom de l'application.
 *
 * @returns Image vectorielle.
 */
export function BrandMark(): JSX.Element {
  return (
    <svg width="28" height="28" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <rect width="512" height="512" rx="96" fill="#1e4d39" />
      <circle cx="330" cy="168" r="46" fill="#e8b34b" />
      <path d="M96 330 L206 168 L262 250 L298 208 L416 330 Z" fill="#f6f4ef" />
      <path
        d="M96 378 q40 -32 80 0 t80 0 t80 0 t80 0"
        fill="none"
        stroke="#f6f4ef"
        strokeWidth="22"
        strokeLinecap="round"
      />
    </svg>
  );
}
