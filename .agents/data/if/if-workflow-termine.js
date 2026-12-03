import fs from 'node:fs';
import path from 'node:path';

/**
 * Script d'aiguillage If — Vérifie si toute la planification est réellement terminée
 * (`CASE_ACTIVE: AUCUN` et plus aucune ligne `A_VERIFIER`, `EN_COURS` ou `A_FAIRE`).
 *
 * @returns {boolean} true -> port 0 (terminé -> n-done), false -> port 1 (continuer -> n-if-spec)
 */
export default function ifWorkflowTermine() {
  const planPath = path.join(process.cwd(), 'out', 'generation-tests', 'planification.md');
  if (!fs.existsSync(planPath)) {
    return true;
  }

  const content = fs.readFileSync(planPath, 'utf8');
  const caseMatch = content.match(/^CASE_ACTIVE:\s*(.+)$/m);
  const caseActive = caseMatch?.[1]?.trim() ?? '';
  const hasRemainingWork = /\|\s*(?:A_VERIFIER|EN_COURS|A_FAIRE)\s*\|/i.test(content);

  return (!caseActive || caseActive === 'AUCUN') && !hasRemainingWork;
}
