import fs from 'node:fs';
import path from 'node:path';

/**
 * Script d'aiguillage If — Déclenche la revue du Chef par lots de 10 tests écrits
 * (ou sur le reliquat `A_VERIFIER` en fin de planification).
 *
 * @returns {boolean} true -> port 0 (appeler le Chef), false -> port 1 (continuer sans Chef)
 */
export default function ifControleChef10() {
  const planPath = path.join(process.cwd(), 'out', 'generation-tests', 'planification.md');
  if (!fs.existsSync(planPath)) {
    return false;
  }

  const content = fs.readFileSync(planPath, 'utf8');
  const caseMatch = content.match(/^CASE_ACTIVE:\s*(.+)$/m);
  const caseActive = caseMatch?.[1]?.trim() ?? '';

  const pendingMatches = content.match(/\|\s*A_VERIFIER\s*\|/gi);
  const pendingCount = pendingMatches ? pendingMatches.length : 0;

  if (pendingCount >= 10) {
    return true;
  }

  if ((!caseActive || caseActive === 'AUCUN') && pendingCount > 0) {
    return true;
  }

  return false;
}
