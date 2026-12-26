# PBIX Analyzer

**[▶ Try it now](https://ericvrocha.github.io/Analisador-PBIX/?lang=en)** — online demo with synthetic data. The analyzed file never leaves your computer: all processing happens locally in the browser. License: [MIT](LICENSE).

A tool that analyzes Power BI reports (`.pbix`, `.pbit`, PBIP projects in `.zip`) in the browser, without uploading the file anywhere, and flags layout, Power Query, data model, accessibility and governance issues. It produces a 0–100 score and a suggested decision (fix before publishing, publish with caveats, or ready for final review).

The score is a best-practice triage. It does not guarantee that the report numbers are correct.

## Features

- Findings by category and severity, with search and filters; copy summary; download JSON/CSV.
- Export the analysis as **HTML**, **PDF** (print) or **Markdown**, plus JSON/CSV.
- **Compare two versions**: pick two exported JSON files (before/after) to see score change, new and resolved findings.
- Rules for RLS roles, incremental refresh, relationship cardinality and measures without display folders.
- `DataModel` in `.pbix`: the tool detects the format (uncompressed ABF, XPress9, or multithreaded XPress9) and, for XPress9, counts chunks and estimates the uncompressed size. Full reading (DAX, relationships, RLS) still happens outside the browser — it requires an XPress9 decoder and an ABF container parser; use `.pbit`/PBIP or Tabular Editor/BPA for that part.
- **CLI** (Node ≥ 18, no dependencies): `node cli/analisador.mjs file.pbit --json` or `--md`.

## Structure

- `src/analisador-pbix.html`: the tool, in a single file.
- `cli/analisador.mjs`: command-line version.
- `tests/`: synthetic test file generators and runner.
- `docs/`: scoring rules and project document.

## Data

All test files are synthetic and program-generated. There is no real or personal data in this repository.
