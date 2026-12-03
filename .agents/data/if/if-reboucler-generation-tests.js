import fs from 'node:fs';
import path from 'node:path';

/**
 * Script d'aiguillage If — Décision après revue par lot du Chef pour generation-tests.
 * Priorité à l'état réel de `out/generation-tests/planification.md` afin de ne jamais
 * clore prématurément le workflow s'il reste des CASE `EN_COURS`, `A_FAIRE` ou `A_VERIFIER`.
 *
 * @param {Record<string, { blockType: string, value: unknown, power: number }>} sac
 * @returns {boolean} true -> port 0 (continuer), false -> port 1 (fin)
 */
export default function ifRebouclerGenerationTests(sac) {
  const planPath = path.join(process.cwd(), 'out', 'generation-tests', 'planification.md');
  if (fs.existsSync(planPath)) {
    const content = fs.readFileSync(planPath, 'utf8');
    const caseMatch = content.match(/^CASE_ACTIVE:\s*(.+)$/m);
    const caseActive = caseMatch?.[1]?.trim() ?? '';
    const hasRemainingWork = /\|\s*(?:A_VERIFIER|EN_COURS|A_FAIRE)\s*\|/i.test(content);

    return (Boolean(caseActive) && caseActive !== 'AUCUN') || hasRemainingWork;
  }

  if (!sac || typeof sac !== 'object') {
    return false;
  }

  const messages = Object.values(sac).filter((msg) => msg && typeof msg === 'object');
  for (const msg of messages) {
    let text = '';
    if (typeof msg.value === 'string') {
      text = msg.value;
    } else if (msg.value && typeof msg.value === 'object') {
      text = JSON.stringify(msg.value);
    }

    if (!text) continue;
    if (text.includes('DECISION: TOUT_TERMINE')) return false;
    if (
      text.includes('DECISION: CONTINUER') ||
      text.includes('DECISION: TEST_SUIVANT') ||
      text.includes('REBOUCLER')
    ) {
      return true;
    }
  }

  return false;
}
