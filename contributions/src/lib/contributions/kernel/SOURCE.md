# Kernel copy

These six files are a fixed copy of the Vespi kernel receipt modules.

- Commit: `005d7b8` of the kernel repo (`C:/Claude/founder/proyectos/vespi/kernel`).
- Origin: `src/contributions.js`, `src/receipt.js`, `src/context.js`, `src/time.js`, `src/zk.js` and `src/authority.js`.
- Do not edit: change the source and re-copy.

Each file starts with three comment lines of provenance; the rest is the kernel source byte for byte. `src/lib/contributions/kernel.test.ts` checks the sha256 of each body against the kernel commit.

## Kernel tests

`tests/` holds the six contribution test files of the kernel branch `contributions/recibo` at the same commit, and `CONTRIBUTIONS_RECEIPT_V1.md` its receipt schema, which two of them read. Each file starts with provenance lines; the only edits are the paths pointed at this copy, and the kernel's own CHANGELOG test is left out. `npm run test:contributions` runs them against the vendored modules, so the copy is checked by the same tests as its source.
