import fs from 'node:fs';
import path from 'node:path';

/**
 * Script d'aiguillage If — Détection de changement de SPEC pour ClearContext sélectif.
 *
 * Lit `CASE_ACTIVE` dans `out/generation-tests/planification.md`, extrait la SPEC
 * (`**Spécification :** SPEC-...`) du fichier CASE actif, puis la compare avec
 * `out/generation-tests/last-spec.txt` :
 * - Changement de SPEC (ou 1er tour) → met à jour `last-spec.txt` et retourne `true` (port 0 → ClearContext).
 * - Même SPEC (autre CASE de la même SPEC ou boucle de correction) → retourne `false` (port 1 → garde la mémoire).
 *
 * @returns {boolean} true -> port 0 (effacer mémoire), false -> port 1 (conserver mémoire)
 */
export default function ifChangementSpec() {
  const rootDir = process.cwd();
  const outDir = path.join(rootDir, 'out', 'generation-tests');
  const planPath = path.join(outDir, 'planification.md');
  const lastSpecPath = path.join(outDir, 'last-spec.txt');

  if (!fs.existsSync(planPath)) {
    return false;
  }

  const planContent = fs.readFileSync(planPath, 'utf8');
  const caseLineMatch = planContent.match(/^CASE_ACTIVE:\s*(.+)$/m);
  const caseRelPath = caseLineMatch?.[1]?.trim();

  if (!caseRelPath || caseRelPath === 'AUCUN') {
    return false;
  }

  let currentSpec = '';
  const caseFullPath = path.resolve(rootDir, caseRelPath);
  if (fs.existsSync(caseFullPath)) {
    const caseContent = fs.readFileSync(caseFullPath, 'utf8');
    const specMatch = caseContent.match(/\*\*Sp[ée]cification\s*:\*\*\s*`?(SPEC-[A-Z0-9-]+)`?/i);
    if (specMatch?.[1]) {
      currentSpec = specMatch[1].trim();
    }
  }

  if (!currentSpec) {
    const planSpecMatch = planContent.match(/^SPEC_ACTIVE:\s*(SPEC-[A-Z0-9-]+)/m);
    if (planSpecMatch?.[1]) {
      currentSpec = planSpecMatch[1].trim();
    }
  }

  if (!currentSpec) {
    return true;
  }

  const lastSpec = fs.existsSync(lastSpecPath)
    ? fs.readFileSync(lastSpecPath, 'utf8').trim()
    : '';

  if (currentSpec !== lastSpec) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(lastSpecPath, `${currentSpec}\n`, 'utf8');
    return true;
  }

  return false;
}

