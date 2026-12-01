/**
 * Script d'aiguillage If — Décision après revue par lot du Chef pour generation-tests.
 *
 * @param {Record<string, { blockType: string, value: unknown, power: number }>} sac
 * @returns {boolean} true -> port 0 (continuer), false -> port 1 (fin)
 */
export default function ifRebouclerGenerationTests(sac) {
  if (!sac || typeof sac !== 'object') {
    return false;
  }

  const messages = Object.values(sac).filter((msg) => msg && typeof msg === 'object');
  if (messages.length === 0) {
    return false;
  }

  for (const msg of messages) {
    let text = '';
    if (typeof msg.value === 'string') {
      text = msg.value;
    } else if (msg.value && typeof msg.value === 'object') {
      text = JSON.stringify(msg.value);
    }

    if (!text) continue;

    if (text.includes('DECISION: TOUT_TERMINE')) {
      return false;
    }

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
