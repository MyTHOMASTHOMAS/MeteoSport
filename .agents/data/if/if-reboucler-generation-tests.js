/**
 * Script d'aiguillage If — Décision de rebouclage pour generation-tests.
 * Reçoit le sac d'entrées et détermine si le workflow doit continuer (port 0) ou s'arrêter (port 1).
 *
 * @param {Record<string, { blockType: string, value: unknown, power: number }>} sac
 * @returns {boolean} true -> port 0 (continuer/reboucler), false -> port 1 (fin)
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

    // Priorité à l'ordre d'arrêt explicite
    if (text.includes('DECISION: TOUT_TERMINE')) {
      return false;
    }

    // Décisions déclenchant la poursuite de la boucle
    if (
      text.includes('DECISION: CORRIGER_TEST') ||
      text.includes('DECISION: TEST_SUIVANT') ||
      text.includes('REBOUCLER')
    ) {
      return true;
    }
  }

  return false;
}

