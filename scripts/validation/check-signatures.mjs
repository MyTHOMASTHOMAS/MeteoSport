/**
 * Contrôles déterministes des signatures d'architecture (tdd/docs/signature/).
 *
 * Couche 1 du workflow « vérification des signatures » : tout ce qui se vérifie
 * sans jugement (inventaires, identifiants, décomptes, références croisées).
 * Les contrôles sémantiques (cohérence avec specs / ADR / maquettes) sont faits
 * ensuite par les agents.
 *
 * Usage : node scripts/validation/check-signatures.mjs [--json]
 * Sortie : out/validation-signatures/controles-mecaniques.{md,json}
 * Code retour : 0 si aucune erreur, 1 sinon (les avertissements ne bloquent pas).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SIG_DIR = path.join(ROOT, "tdd/docs/signature");
const SPECS_DIR = path.join(ROOT, "tdd/specs");
const ADR_DIR = path.join(ROOT, "tdd/docs/adr");
const CDC = path.join(ROOT, "tdd/docs/cdc/cahier-des-charges-v1.md");
const MAQ_DIR = path.join(ROOT, "tdd/docs/maquette");
const OUT_DIR = path.join(ROOT, "out/validation-signatures");

const read = (p) => fs.readFileSync(p, "utf8");
const errors = [];
const warnings = [];
const err = (doc, msg) => errors.push({ doc, msg });
const warn = (doc, msg) => warnings.push({ doc, msg });

// Préfixe d'identifiant -> dossier attendu (depuis la racine du dépôt)
const PREFIX_DIR = {
  "SHD-CST": "shared/src/constants/",
  "SHD-SCH": "shared/src/schemas/",
  "SHD-TYP": "shared/src/types/",
  "SHD-UTL": "shared/src/utils/",
  "SRV-TYP": "server/src/types/",
  "SRV-UTL": "server/src/utils/",
  "SRV-DOM": "server/src/domain/",
  "SRV-LIB": "server/src/libs/",
  "SRV-CFG": "server/src/config/",
  "SRV-SVC": "server/src/services/",
  "SRV-CTL": "server/src/controllers/",
  "SRV-MDW": "server/src/middlewares/",
  "SRV-RTE": "server/src/routes/",
  "SRV-CLI": "server/src/cli/",
  "SRV-ROOT": "server/src/",
  "WEB-CST": "web/src/constants/",
  "WEB-TYP": "web/src/types/",
  "WEB-UTL": "web/src/utils/",
  "WEB-LIB": "web/src/libs/",
  "WEB-CFG": "web/src/config/",
  "WEB-SVC": "web/src/services/",
  "WEB-API": "web/src/api/",
  "WEB-STO": "web/src/stores/",
  "WEB-HK": "web/src/hooks/",
  "WEB-UI": "web/src/components/ui/",
  "WEB-FT": "web/src/components/features/",
  "WEB-LAY": "web/src/layouts/",
  "WEB-PG": "web/src/pages/",
  "WEB-APP": "web/src/app/",
};
const ID_RE = /^(SHD|SRV|WEB)-[A-Z]+-\d{3}$/;
const ID_ANY_RE = /\b(?:SHD|SRV|WEB)-(?:[A-Z]+)-\d{3}\b/g;

// ---------------------------------------------------------------------------
// 1. Inventaires
// ---------------------------------------------------------------------------
const sigFiles = fs
  .readdirSync(SIG_DIR)
  .filter(
    (f) =>
      f.startsWith("signature-") &&
      f.endsWith(".md") &&
      !f.endsWith(".template.md"),
  );

const inventory = new Map(); // id -> { doc, path, desc }
const pathToId = new Map();
const perDoc = {};
const treeIdsPerDoc = {};

for (const doc of sigFiles) {
  const text = read(path.join(SIG_DIR, doc));
  const m = text.match(
    /<!-- SIGNATURE-INVENTORY-START -->([\s\S]*?)<!-- SIGNATURE-INVENTORY-END -->/,
  );
  if (!m) {
    err(doc, "Bloc SIGNATURE-INVENTORY absent");
    continue;
  }
  const rows = m[1]
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|"));
  const header = rows.shift();
  if (!/fileId\s*\|\s*filepath\s*\|\s*file description/i.test(header ?? "")) {
    err(doc, `En-tête d'inventaire inattendu : ${header}`);
  }
  rows.shift(); // séparateur
  perDoc[doc] = [];
  for (const row of rows) {
    const cells = row
      .slice(1, -1)
      .split("|")
      .map((c) => c.trim().replace(/^`|`$/g, ""));
    const [id, fp, desc] = cells;
    if (!ID_RE.test(id)) {
      err(doc, `Identifiant mal formé : "${id}"`);
      continue;
    }
    if (!desc || desc.length < 10)
      warn(doc, `${id} : description vide ou trop courte`);
    if (inventory.has(id))
      err(doc, `${id} en double (déjà dans ${inventory.get(id).doc})`);
    if (pathToId.has(fp))
      err(doc, `Chemin ${fp} en double (${pathToId.get(fp)} et ${id})`);
    const prefix = id.replace(/-\d{3}$/, "");
    const dir = PREFIX_DIR[prefix];
    if (!dir)
      err(
        doc,
        `${id} : préfixe ${prefix} inconnu (absent de signature.md §3.2)`,
      );
    else if (!fp.startsWith(dir))
      err(doc, `${id} : chemin ${fp} hors du dossier attendu ${dir}`);
    else if (prefix === "SRV-ROOT" && fp.slice(dir.length).includes("/"))
      err(doc, `${id} : fichier racine N6 dans un sous-dossier (${fp})`);
    if (!/\.(ts|tsx)$/.test(fp))
      warn(doc, `${id} : extension inattendue (${fp})`);
    if (/\.tsx$/.test(fp) && /^(shared|server)\//.test(fp))
      err(doc, `${id} : fichier JSX hors de web/ (${fp})`);
    inventory.set(id, { doc, path: fp, desc });
    pathToId.set(fp, id);
    perDoc[doc].push(id);
  }
  // Identifiants de l'arbre (§3.1) : « # [SRV-CTL-001] »
  const treeBlock = text.split(/###\s+3\.2/)[0];
  treeIdsPerDoc[doc] = new Set(
    [...treeBlock.matchAll(/\[((?:SHD|SRV|WEB)-[A-Z]+-\d{3})\]/g)].map(
      (x) => x[1],
    ),
  );
}

// Arbre ↔ inventaire
for (const doc of Object.keys(perDoc)) {
  const inv = new Set(perDoc[doc]);
  const tree = treeIdsPerDoc[doc];
  if (tree.size === 0) {
    warn(doc, "Aucun identifiant [XXX-YYY-nnn] trouvé dans l'arbre §3.1");
    continue;
  }
  for (const id of inv)
    if (!tree.has(id))
      err(doc, `${id} dans l'inventaire mais absent de l'arbre §3.1`);
  for (const id of tree)
    if (!inv.has(id))
      err(doc, `${id} dans l'arbre §3.1 mais absent de l'inventaire`);
}

// Arbre : nom de fichier cohérent avec l'inventaire
for (const doc of Object.keys(perDoc)) {
  const text = read(path.join(SIG_DIR, doc));
  for (const mm of text.matchAll(
    /([\w.\-]+\.tsx?)\s+#\s*\[((?:SHD|SRV|WEB)-[A-Z]+-\d{3})\]/g,
  )) {
    const [, name, id] = mm;
    const entry = inventory.get(id);
    if (entry && path.posix.basename(entry.path) !== name) {
      err(
        doc,
        `${id} : nom dans l'arbre (${name}) ≠ inventaire (${path.posix.basename(entry.path)})`,
      );
    }
  }
}

// Numérotation continue par préfixe
const byPrefix = {};
for (const id of inventory.keys()) {
  const prefix = id.replace(/-\d{3}$/, "");
  (byPrefix[prefix] ??= []).push(Number(id.slice(-3)));
}
for (const [prefix, nums] of Object.entries(byPrefix)) {
  nums.sort((a, b) => a - b);
  const missing = [];
  for (let i = 1; i <= nums.at(-1); i++)
    if (!nums.includes(i)) missing.push(String(i).padStart(3, "0"));
  if (missing.length)
    warn("*", `${prefix} : numéros manquants ${missing.join(", ")}`);
}

// Décomptes déclarés dans signature.md
const master = read(path.join(SIG_DIR, "signature.md"));
for (const mm of master.matchAll(
  /\[`(signature-[\w-]+\.md)`\]\(\.\/[\w-]+\.md\)\s*\|\s*(\d+)\s*\|/g,
)) {
  const [, doc, n] = mm;
  const actual = perDoc[doc]?.length;
  if (actual === undefined)
    err("signature.md", `Document listé introuvable : ${doc}`);
  else if (actual !== Number(n))
    err("signature.md", `${doc} : ${n} annoncés, ${actual} dans l'inventaire`);
}
for (const doc of Object.keys(perDoc)) {
  if (!master.includes(doc))
    err("signature.md", `${doc} absent du tableau des signatures de couche`);
}
const ws = { shared: 0, server: 0, web: 0 };
for (const { path: p } of inventory.values()) ws[p.split("/")[0]]++;
for (const mm of master.matchAll(
  /\|\s*`(shared|server|web)\/src\/`\s*\|[^|]*\|\s*\**(\d+)\**\s*\|/g,
)) {
  if (ws[mm[1]] !== Number(mm[2]))
    err(
      "signature.md",
      `${mm[1]} : ${mm[2]} annoncés, ${ws[mm[1]]} inventoriés`,
    );
}
const total = inventory.size;
const announcedTotals = new Set(
  [...master.matchAll(/\*\*(\d+)(?: fichiers)?\*\*/g)]
    .map((x) => Number(x[1]))
    .filter((n) => n > 100),
);
for (const n of announcedTotals)
  if (n !== total)
    err("signature.md", `Total annoncé ${n} ≠ ${total} inventoriés`);

// ---------------------------------------------------------------------------
// 2. Références croisées
// ---------------------------------------------------------------------------
const specText = fs
  .readdirSync(SPECS_DIR)
  .filter((f) => f.endsWith(".md") && !f.includes("template"))
  .map((f) => read(path.join(SPECS_DIR, f)))
  .join("\n");
const specIds = new Set(specText.match(/\bSPEC-[A-Z]+-\d{2}\b/g));
const caseIds = new Set(specText.match(/\bCASE-[A-Z]+-\d{2,3}\b/g));
const cdcText = read(CDC);
const reqIds = new Set(
  [...cdcText.matchAll(/^\|\s*(REQ-\d{3}|R-\d{2})\s*\|/gm)].map((x) => x[1]),
);
const adrIds = new Set(
  fs
    .readdirSync(ADR_DIR)
    .map((f) => f.match(/^(ADR-\d{3})-/)?.[1])
    .filter(Boolean),
);
const maqIds = new Set(
  fs
    .readdirSync(MAQ_DIR)
    .map((f) => f.match(/^(ECR-[A-Z]+-\d{2})-/)?.[1])
    .filter(Boolean),
);

const expandRanges = (text) => {
  // CASE-ARCH-01..15 / CASE-ARCH-01 à 37 / SPEC-AUTH-01..11
  const out = [];
  for (const mm of text.matchAll(
    /\b((?:CASE|SPEC)-[A-Z]+)-(\d{2,3})(?:`)?\s*(?:\.\.|à\s+`?(?:\1-)?)(\d{2,3})\b/g,
  )) {
    const [, base, a, b] = mm;
    for (let i = Number(a); i <= Number(b); i++)
      out.push(`${base}-${String(i).padStart(a.length, "0")}`);
  }
  return out;
};

const refsReport = {};
const allSigDocs = ["signature.md", ...sigFiles];
for (const doc of allSigDocs) {
  const text = read(path.join(SIG_DIR, doc));
  const check = (re, set, label) => {
    for (const id of new Set(text.match(re) ?? []))
      if (!set.has(id)) err(doc, `${label} inconnu : ${id}`);
  };
  check(/\bSPEC-[A-Z]+-\d{2}\b/g, specIds, "SPEC");
  check(/\bCASE-[A-Z]+-\d{2,3}\b/g, caseIds, "CASE");
  check(/\bREQ-\d{3}\b/g, reqIds, "REQ");
  check(/(?<![\w-])R-\d{2}\b/g, reqIds, "Règle");
  check(/\bADR-\d{3}\b/g, adrIds, "ADR");
  check(/\bECR-[A-Z]+-\d{2}\b/g, maqIds, "Écran");
  for (const id of new Set(expandRanges(text))) {
    if (id.startsWith("CASE") && !caseIds.has(id))
      err(doc, `CASE inconnu (dans une plage) : ${id}`);
    if (id.startsWith("SPEC") && !specIds.has(id))
      err(doc, `SPEC inconnue (dans une plage) : ${id}`);
  }
  // Identifiants de fichiers cités en prose
  for (const id of new Set(text.match(ID_ANY_RE) ?? [])) {
    if (!inventory.has(id) && !/-0{3}$/.test(id))
      err(doc, `Identifiant de fichier cité mais non inventorié : ${id}`);
  }
  // Liens Markdown relatifs
  for (const mm of text.matchAll(/\]\((\.{1,2}\/[^)#\s]+)(?:#[^)]*)?\)/g)) {
    const target = path.resolve(SIG_DIR, mm[1]);
    if (!fs.existsSync(target)) err(doc, `Lien cassé : ${mm[1]}`);
  }
  // Chemins hors tdd/ et hors code
  for (const mm of text.matchAll(/`(out\/[^`]+)`/g))
    warn(doc, `Chemin hors tdd/ cité : ${mm[1]}`);
  // Placeholders du gabarit
  for (const mm of text.matchAll(
    /<(date|auteur|NOM-PROJET|couche[^>]*|module|sous-dossier)>/g,
  ))
    err(doc, `Placeholder non rempli : ${mm[0]}`);
  refsReport[doc] = {
    spec: (text.match(/\bSPEC-[A-Z]+-\d{2}\b/g) ?? []).length,
    case: (text.match(/\bCASE-[A-Z]+-\d{2,3}\b/g) ?? []).length,
  };
}

// Références CASE des specs jamais citées par les signatures (information)
const sigAll = allSigDocs.map((d) => read(path.join(SIG_DIR, d))).join("\n");
const citedCases = new Set([
  ...(sigAll.match(/\bCASE-[A-Z]+-\d{2,3}\b/g) ?? []),
  ...expandRanges(sigAll),
]);
const uncitedSpecs = [...specIds]
  .filter((s) => !sigAll.includes(s) && !expandRanges(sigAll).includes(s))
  .sort();
if (uncitedSpecs.length)
  warn(
    "*",
    `SPEC jamais citées par les signatures : ${uncitedSpecs.join(", ")}`,
  );
const uncitedMaq = [...maqIds].filter((s) => !sigAll.includes(s)).sort();
if (uncitedMaq.length)
  warn(
    "*",
    `Écrans (maquettes) jamais cités par les signatures : ${uncitedMaq.join(", ")}`,
  );

// ---------------------------------------------------------------------------
// 3. Sortie
// ---------------------------------------------------------------------------
fs.mkdirSync(OUT_DIR, { recursive: true });
const summary = {
  date: new Date().toISOString(),
  documents: Object.fromEntries(
    Object.entries(perDoc).map(([d, ids]) => [d, ids.length]),
  ),
  total,
  workspaces: ws,
  referentiel: {
    spec: specIds.size,
    case: caseIds.size,
    reqEtRegles: reqIds.size,
    adr: adrIds.size,
    ecrans: maqIds.size,
  },
  casesCiteesParLesSignatures: citedCases.size,
  errors,
  warnings,
};
fs.writeFileSync(
  path.join(OUT_DIR, "controles-mecaniques.json"),
  JSON.stringify(summary, null, 2),
);
fs.writeFileSync(
  path.join(OUT_DIR, "inventaire.json"),
  JSON.stringify(Object.fromEntries(inventory), null, 2),
);

const md = [
  "# Contrôles mécaniques des signatures",
  "",
  `Exécuté le ${summary.date} — ${total} fichiers inventoriés (shared ${ws.shared}, server ${ws.server}, web ${ws.web}).`,
  "",
  `Référentiel lu : ${specIds.size} SPEC, ${caseIds.size} CASE, ${reqIds.size} REQ/R, ${adrIds.size} ADR, ${maqIds.size} écrans.`,
  "",
  `## Erreurs (${errors.length})`,
  "",
  ...(errors.length
    ? errors.map((e) => `- **${e.doc}** — ${e.msg}`)
    : ["Aucune."]),
  "",
  `## Avertissements (${warnings.length})`,
  "",
  ...(warnings.length
    ? warnings.map((w) => `- **${w.doc}** — ${w.msg}`)
    : ["Aucun."]),
  "",
].join("\n");
fs.writeFileSync(path.join(OUT_DIR, "controles-mecaniques.md"), md);

if (process.argv.includes("--json"))
  console.log(JSON.stringify(summary, null, 2));
else console.log(md);
process.exit(errors.length ? 1 : 0);
