import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("./", import.meta.url);
const catalogPath = new URL("catalog.json", root);
const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
const entries = [...catalog.results, ...catalog.issues].flatMap(record => record.lean);
const uniqueEntries = [...new Map(entries.map(entry => [entry.name, entry])).values()];
const args = process.argv.slice(2);
const opts = new Set(args);

if (opts.has("--refresh-pins")) {
  const repoArgument = args[args.indexOf("--refresh-pins") + 1];
  const repo = repoArgument && !repoArgument.startsWith("--")
    ? repoArgument
    : fileURLToPath(new URL("../../", root));
  const files = new Map();
  for (const entry of entries.filter(entry => !entry.worktree)) {
    if (!files.has(entry.path)) {
      const source = execFileSync("git", ["-C", repo, "show", `${catalog.commit}:${entry.path}`], {
        encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
      });
      files.set(entry.path, source.split(/\r?\n/));
    }
    const name = entry.name.split(".").at(-1);
    const pattern = new RegExp(`^\\s*(?:(?:noncomputable|protected)\\s+)*(?:theorem|lemma|def|structure|abbrev|instance)\\s+${name}(?=\\s|[:({]|$)`);
    const matches = files.get(entry.path).flatMap((line, index) => pattern.test(line) ? [index + 1] : []);
    if (matches.length !== 1) throw new Error(`${entry.name} in ${entry.path}: expected 1 declaration, found ${matches.length}.`);
    entry.line = matches[0];
  }
  await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
}

if (opts.has("--print-audit") || opts.has("--print-working-tree-audit")) {
  const workingTree = opts.has("--print-working-tree-audit");
  const toAudit = uniqueEntries.filter(entry => Boolean(entry.worktree) === workingTree);
  const imports = [...new Set(toAudit.map(entry => entry.path.replace(/\.lean$/, "").replaceAll("/", ".")))];
  const queries = toAudit.flatMap(entry => [`#check ${entry.name}`, `#print axioms ${entry.name}`]);
  process.stdout.write([...imports.map(module => `import ${module}`), "", ...queries, ""].join("\n"));
} else if (!opts.has("--refresh-pins")) {
  await build();
}

async function build() {
  if (!/^[\da-f]{40}$/.test(catalog.commit)) throw new Error("Expected a full Git commit in catalog.json.");
  const statusIds = new Set(catalog.statuses.map(status => status.id));
  const paperIds = new Set(catalog.papers.map(paper => paper.id));
  const resultIds = new Set();
  for (const result of catalog.results) {
    if (resultIds.has(result.id) || !statusIds.has(result.status) || !result.summaryZh || !result.sources.length) {
      throw new Error(`Incomplete or duplicate result ${result.id}.`);
    }
    resultIds.add(result.id);
    if (result.status === "partial" && !result.remaining) throw new Error(`Expected remaining work for ${result.id}.`);
    if (result.status === "formalized" && (!result.dependency || !result.lean.length || result.lean.some(entry => entry.worktree))) {
      throw new Error(`Missing pinned proof evidence for ${result.id}.`);
    }
  }
  for (const record of [...catalog.results, ...catalog.issues]) {
    if (record.sources.some(source => !paperIds.has(source.paper) || !source.location)) throw new Error("Invalid paper reference.");
  }
  const evidence = (await readFile(new URL("proof-audit.txt", root), "utf8")).replaceAll("\r\n", "\n");
  if (!evidence.startsWith("FQFP Git commit " + catalog.commit + "\n")) throw new Error("The dependency audit uses a different Git commit.");
  assertAxioms(evidence.split("Working-tree candidates\n")[0], uniqueEntries.filter(entry => !entry.worktree));
  for (const entry of entries.filter(entry => !entry.worktree)) {
    if (!Number.isInteger(entry.line) || entry.line <= 0) throw new Error(`Missing Git anchor for ${entry.name}.`);
    entry.url = `${catalog.repository}/blob/${catalog.commit}/${entry.path}#L${entry.line}`;
  }
  await mkdir(new URL("dist/", root), { recursive: true });
  await cp(new URL("web/", root), new URL("dist/", root), { recursive: true });
  await writeFile(new URL("dist/catalog.json", root), JSON.stringify(catalog, null, 2) + "\n");
  await writeFile(new URL("dist/proof-audit.txt", root), evidence);
  process.stdout.write(`Built ${catalog.results.length} results and ${catalog.issues.length} known issues.\n`);
}

function assertAxioms(evidence, declarations) {
  const standardAxioms = new Set(["propext", "Classical.choice", "Quot.sound"]);
  for (const entry of declarations) {
    const prefix = `'${entry.name}'`;
    const record = evidence.slice(evidence.indexOf("\n" + prefix) + 1);
    if (!record.startsWith(prefix)) throw new Error(`Missing axiom evidence for ${entry.name}.`);
    const claim = record.slice(prefix.length);
    if (claim.startsWith(" does not depend on any axioms")) continue;
    const axioms = claim.match(/^ depends on axioms: \[([^\]]*)\]/)?.[1]?.split(/,\s*/);
    if (!axioms || axioms.some(axiom => !standardAxioms.has(axiom))) {
      throw new Error(`Missing or nonstandard axiom evidence for ${entry.name}.`);
    }
  }
}
