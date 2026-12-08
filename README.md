# TrotterZoo

[TrotterZoo](https://brycet233.github.io/TrotterZoo/) tracks the formalization of product formulas in [Foresight Quantum Formalization Projects](https://github.com/BryceT233/Foresight-Quantum-Formalization-Projects) (FQFP), a Lean library. The index is generated from [catalog.json](catalog.json). Each result has a stable ID, a formula family, one conclusion, a short English summary, versioned paper references, key assumptions, a status, and Lean evidence. Multiple references belong in the same `sources` array when they describe the same conclusion. Use `anchor` to link directly to a theorem or equation when the paper has a stable HTML ID. A paper can also carry a `journalUrl`. Record documented discrepancies in `issues` and ordinary completion work in the result’s `remaining` field.

## Build and publish

Run `node build.mjs` with Node.js 24 to validate the manifest and proof output and generate `dist/`. The builder uses the recorded source anchors and works from a standalone clone of this Site repository. Serve `dist/` over HTTP to preview the site. Its asset and data URLs are relative to the project path.

Put this Site source at the root of its own GitHub repository. In **Settings → Pages**, select **GitHub Actions** as the publishing source. Review the files served by `dist/`, including the manifest and the proof audit for working-tree candidates, before making the site public. In **Actions**, run **Deploy TrotterZoo to GitHub Pages**. Each run publishes the generated `dist/` directory.

## Updating the audit

1. Select the FQFP Git commit to audit and update `commit` and `auditDate`. Enter full Lean names and paths relative to FQFP. Set `worktree: true` only for candidates without source at the selected commit.
2. Resolve declaration line numbers with `node build.mjs --refresh-pins <path-to-fqfp-checkout>`. The path is optional when this Site checkout is nested under `sites/` in FQFP.
3. Generate the Lean audit input with `node build.mjs --print-audit`. Use `lake env lean` to check it against a build of the selected commit. Put the output after the `FQFP Git commit <sha>` header in `proof-audit.txt`. For a separate working-tree check, generate the input with `node build.mjs --print-working-tree-audit` and put the output after the `Working-tree candidates` heading.
4. Run `node build.mjs` to verify that the pinned declarations use only standard Lean axioms. Review the theorem types and paper correspondence before changing any status. Push approved updates to the GitHub repository and run the Pages workflow.
