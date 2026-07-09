# 2026 Source Refresh: DOJ/FBI/Public-Record Update

Updated: 2026-05-25

This brief records the source-refresh inputs used by the OWL site update. It prioritizes official DOJ/FBI/Congress records and labels media as context only.

## Official source hubs

- DOJ Epstein Library: https://www.justice.gov/epstein
- DOJ Disclosures: https://www.justice.gov/epstein/doj-disclosures
- DOJ/FBI FOIA list: https://www.justice.gov/epstein/doj-disclosures/foia-federal-bureau-investigation-fbi
- FBI Vault legacy collection: https://vault.fbi.gov/jeffrey-epstein
- House Oversight DOJ-provided records release: https://oversight.house.gov/release/oversight-committee-releases-epstein-records-provided-by-the-department-of-justice/

## Caution rules added to the UI

- Court-proven facts, official records, credible reporting, and researcher inference are separated visually.
- Network graph edges generated from role/category metadata are exploratory unless specifically sourced.
- Media transcripts are context, not primary evidence.
- Redactions and omissions are explained as privacy/protective-order/CSAM/grand-jury limitations where applicable, not automatically treated as proof of a hidden claim.

## Video transcript acquisition

A GitHub copy of `youtube-transcript-api` was cloned to `/Users/cody/tools/youtube-transcript-api`; transcripts were fetched into `research/transcripts/`.

## July 2026 video briefing update

Updated: 2026-07-09

- User-submitted YouTube links were processed with `yt-dlp` for metadata and available captions.
- New site entries publish caption-derived notes only, not full third-party transcripts.
- Creator-led videos are labelled as media context, commentary, or unverified leads unless an official record independently supports a claim.
- The submitted link `https://www.youtube.com/watch?v=nVaxZseEc` was not processed because the video id appears truncated.
- The media UI now renders a video review board with queue filters, risk labels, next verification steps, and timestamp-theme summaries.
- Expanded triage plan: `research/2026-video-review-board.md`.

## July 2026 GitHub and dataset source review

Updated: 2026-07-09

- Added an external source-review layer for the GitHub `epstein-files` topic page, FULL_EPSTEIN_INDEX, its Hugging Face dataset, its raw-file folder, and selected repository/tooling references.
- The site now treats these as discovery, OCR comparison, downloader, RAG, and visualization references rather than primary evidence.
- FULL_EPSTEIN_INDEX is specifically labelled with its own OCR-noise, unverified-material, privacy, and non-official-source cautions.
- GitHub topic repository counts, stars, forks, and update dates are displayed as context only, not quality scores.
- New implementation note: `research/2026-github-source-review.md`.

## July 2026 dossier timeline expansion

Updated: 2026-07-09

- Every person dossier now gets a Timeline tab generated from structured dates, evidence source dates, 2026 disclosure notes, key facts, key actions, case roles, context, and caution notes.
- Undated items are not hidden; they render as source-date TODOs so the next research pass is visible.
- Documents and Connections tabs now populate from the active person record instead of showing generic placeholders.
- EFTA document links now prefer the GitHub-backed Epstein Archive route (`https://epstein-docs.github.io/document/{normalized_efta_id}/`) for browsing, while official DOJ/FBI URLs stay in the source ledger as provenance.
- Implementation and research plan: `research/2026-dossier-timeline-plan.md`.
