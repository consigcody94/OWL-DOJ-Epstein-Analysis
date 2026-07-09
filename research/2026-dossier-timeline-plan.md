# 2026 Dossier Timeline Expansion

Updated: 2026-07-09

Goal: every person dossier needs a usable chronology, even when the current record only has partial dates. The site now generates a timeline for every dossier from existing structured and semi-structured fields, while clearly marking entries that need exact source-date verification.

## Implemented coverage

- Explicit `timeline` fields render as structured timeline events.
- `conviction_date`, `death_date`, and `relationship_period` render as dated/period events.
- `key_evidence` entries render as evidence timeline items using dates extracted from evidence sources or quote text.
- `2026_revelations` entries render as disclosure timeline items with extracted years, date ranges, month-year labels, or source-date TODO labels.
- `key_facts`, `key_actions`, `role_in_enterprise`, `role_in_case`, `testimony`, and `charges_convicted` render as timeline review items.
- `context` and `notes` render as caution/context entries when available.
- Every dossier gets a final research TODO asking for exact file IDs, dates, page numbers, and source images.

## UI behavior

- The dossier modal now populates Overview, Documents, Connections, and Timeline from the active person record.
- The Timeline tab shows total entries, dated entries, and source-date TODOs.
- Undated or partial-date items remain visible and are labelled as needing source-date checks instead of being hidden.
- Documents and evidence excerpts are available in a dedicated Documents tab, not only the Overview tab.
- Connections are shown as tags, case roles, key actions, key facts, testimony, or context groups where the data supports them.

## Research TODOs

- Pin exact source-file IDs and page numbers for every generated TODO timeline item.
- Replace broad phrases such as "2026 release note" with exact release dates where the source ledger supports it.
- Add per-person source images or PDF page anchors when the public files expose stable URLs.
- Split high-sensitivity living-person claims into allegation, denial/response, source status, and next-check events.
- Cross-check all OCR-derived dates against original PDFs/images before treating them as fixed chronology.
- Add manual curated timelines for principal, convicted, staff, witness, defense, and public-figure clusters once exact dates are verified.

## Coverage snapshot

The current dataset contains 43 person dossiers. Runtime timeline generation gives all 43 a Timeline tab with at least one dated/context/source-review event and a visible TODO trail.
