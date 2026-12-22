# Handoff: reading the documents (December 22, 2026)

This branch holds the document-reading work done in a cloud session, so it can be continued on a local machine. Nothing here is on the live site yet.

## Where things stand

| Step | State |
|------|-------|
| Find the repo, review the site, December source refresh | Done, on `master` (commits `32858b6`, `f67379b`). Live at owl-records-analysis.netlify.app (Netlify team "Rockille", site id `8d565501-1c5d-4b02-b731-30ecbf25242d`). |
| Download the full-text corpus and check its checksums | Done in the cloud. Not in the repo: you download it again locally (below). |
| Pull real documents into 72 reading packs (one per person or topic) | Done. 1,766 different documents. Packs are not committed (raw text); they are in the private bundle. |
| Read every pack and write findings | Done. 627 findings, in `reads/findings.json` in the private bundle until a person has reviewed them. |
| Machine-check every quote against its document | Done. All 627 quotes match the source text word for word (whitespace ignored). |
| Second-pass audit for privacy and accuracy | Done. 111 flags, all applied: 102 text corrections (mostly missing dates), 7 findings removed, one whole pack among them. The flags are in the private bundle, because they describe what was removed. |
| Show the findings on the site | Built locally on this branch, not deployed. 376 findings shown; 251 held for a person to review. |
| Missing portraits | Searched Wikimedia Commons; no usable portrait found. Brunel's photo was removed because it was non-free (hotlinked from English Wikipedia). |
| New Netlify deployment | **Not done this session.** The cloud session's network did not allow Netlify. Netlify lists the December 20 deploy on the new team (Rockille) as live with no password; the page itself could not be opened from the cloud to confirm. |

## Where the files are

In this folder: `INSTRUCTIONS.md` (the rules the readers followed) and `AUDIT.md` (the audit rules). Scripts are in `tools/corpus/`.

**Private bundle** (`owl-private-reads.tar.gz`, sent in chat, not in this repo): unpacks to `reads/`. Keep it out of this public repo.

- `findings.json`: **the result; use this one.** One key per pack, with `overview`, `caveats` and `items`. Each item: `doc`, `date`, `kind`, `from`, `to`, `summary`, `quote` (checked), `note`, `url` (DOJ PDF link, on 582 of 627).
- `verified.json`: the same before the audit. `out/`: the readers' raw output. `packs/`: the document text they read. `packs_meta.json`: which documents are in each pack.
- `audit/`: every audit flag and its fix.
- `PRIVATE-NOTES.md`: decisions about named private people.

## Packs

| Pack | Subject | Docs read | Findings |
|------|---------|-----------|----------|
| `acosta` | R. Alexander Acosta | 23 | 9 |
| `ambani` | Anil Ambani | 28 | 6 |
| `andrew` | Prince Andrew | 25 | 9 |
| `ariely` | Dan Ariely | 32 | 9 |
| `attia` | Peter Attia | 25 | 9 |
| `barak` | Ehud Barak | 29 | 9 |
| `black` | Roy Black | 26 | 9 |
| `branson` | Richard Branson | 21 | 9 |
| `brunel` | Jean-Luc Brunel | 32 | 9 |
| `clinton` | Bill Clinton | 23 | 9 |
| `dershowitz` | Alan Dershowitz | 30 | 9 |
| `dubin_eva` | Eva Andersson Dubin | 32 | 7 |
| `gates` | Bill Gates | 24 | 9 |
| `groff` | Lesley Groff | 32 | 9 |
| `jagland` | Thorbjørn Jagland | 32 | 9 |
| `kamen` | Dean Kamen | 21 | 8 |
| `kellen` | Sarah Kellen | 32 | 9 |
| `kotick` | Bobby Kotick | 33 | 9 |
| `lajcak` | Miroslav Lajčák | 30 | 9 |
| `lefkowitz` | Jay Lefkowitz | 19 | 9 |
| `lutnick` | Howard Lutnick | 25 | 9 |
| `mandelson` | Peter Mandelson | 32 | 9 |
| `marcinkova` | Nadia Marcinkova | 16 | 9 |
| `maxwell` | Ghislaine Maxwell | 32 | 9 |
| `mette_marit` | Mette-Marit, Crown Princess of Norway | 8 | 4 |
| `mitchell` | George J. Mitchell | 26 | 9 |
| `modi` | Narendra Modi | 8 | 7 |
| `musk` | Elon Musk | 23 | 9 |
| `poole` | Christopher Poole | 33 | 9 |
| `richardson` | Bill Richardson | 26 | 9 |
| `rodgers` | David Rodgers | 32 | 9 |
| `rothschild` | Ariane de Rothschild | 32 | 9 |
| `shuliak` | Karyna Shuliak | 32 | 9 |
| `sinofsky` | Steven Sinofsky | 30 | 9 |
| `starr` | Ken Starr | 31 | 9 |
| `strauss` | Audrey Strauss | 31 | 9 |
| `t_bank` | Bank compliance and risk reviews of Epstein accounts | 16 | 9 |
| `t_custody2008` | The 2008-2009 Florida jail term and work release | 16 | 9 |
| `t_depo` | Depositions, random sample | 13 | 9 |
| `t_fbi302_a` | FBI interview reports (FD-302), random sample A | 14 | 9 |
| `t_fbi302_b` | FBI interview reports (FD-302), random sample B | 14 | 9 |
| `t_fbi_ec` | FBI internal communications and reports, random sample | 15 | 7 |
| `t_grandjury` | Grand jury material, random sample | 14 | 9 |
| `t_hand` | Handwritten notes (AI transcriptions), random sample | 16 | 8 |
| `t_mcc` | Epstein's detention and death at MCC New York | 16 | 9 |
| `t_npa` | The 2007-2008 non-prosecution agreement, as discussed in emails | 16 | 9 |
| `t_police` | Police reports, random sample | 14 | 8 |
| `t_press` | Press strategy and reputation management | 16 | 8 |
| `t_properties` | The island, the ranch and the houses: staff and operations | 16 | 8 |
| `t_prosecution2019` | The 2019 federal case: warrants, searches and charging | 16 | 9 |
| `t_trusts` | Trusts, companies and money movement | 16 | 8 |
| `tisch` | Steve Tisch | 35 | 9 |
| `trump` | Donald Trump | 23 | 9 |
| `visoski` | Larry Visoski | 32 | 9 |
| `wasserman` | Casey Wasserman | 28 | 8 |
| `wexner` | Les Wexner | 26 | 9 |
| `x_allen` | Woody Allen / Soon-Yi Previn | 32 | 9 |
| `x_bannon` | Steve Bannon | 24 | 9 |
| `x_chomsky` | Noam Chomsky | 24 | 9 |
| `x_indyke` | Darren Indyke | 32 | 9 |
| `x_ito` | Joi Ito | 32 | 9 |
| `x_kahn` | Richard Kahn | 28 | 9 |
| `x_krauss` | Lawrence Krauss | 29 | 9 |
| `x_leonblack` | Leon Black | 32 | 9 |
| `x_nikolic` | Boris Nikolic | 32 | 9 |
| `x_ruemmler` | Kathryn Ruemmler | 32 | 9 |
| `x_staley` | Jes Staley | 30 | 9 |
| `x_sulayem` | Sultan Ahmed bin Sulayem | 27 | 9 |
| `x_summers` | Larry Summers | 27 | 9 |
| `x_thiel` | Peter Thiel | 29 | 9 |
| `x_villafana` | A. Marie Villafaña (line prosecutor, SDFL) | 24 | 9 |
| `x_wolff` | Michael Wolff | 32 | 9 |
Packs starting `x_` are prominent correspondents the site does not yet track. Packs starting `t_` are topics.

## Problems found in the current site

The 36 entries the dossiers show under "Quoted in the record" were checked against the corpus.

**Fix first: a quote credited to the wrong person.** The Kotick dossier says Epstein wrote "I'm all for indoctrinating kids into an economy". In EFTA01762201 (May 3, 2013) that line is in an email from Pablos Holman to Epstein. It also appears in the dossier's bullet list.

| Dossier | Quote | Result |
|---------|-------|--------|
| Musk | "wildest party on your island" | Real: EFTA01977056, November 25, 2012. The site's wording is a paraphrase |
| Branson | "really nice seeing you yesterday" | Real: EFTA00717415, September 11, 2013. The site's version is cut |
| Wasserman | "tight leather outfit" | Real: EFTA02333622, March 16, 2003. The site shows a news paraphrase as a quote |
| Modi | "took advice. and danced and sang in Israel" | Real: EFTA02644070. Check who wrote it before crediting it |
| Kotick | "the girls and i are going to see elon musk" | Real: EFTA01901154, February 24, 2013 |
| Attia | "Got a fresh shipment" | Real, but it is an email subject line: EFTA01745447 |
| Attia | "withdrawal when I don't see him" | Real: EFTA02062573, January 21, 2016. The original says "JE", not "Jeffrey Epstein" |
| Poole | "cool guy (KID)" and "drove him home" | Real: EFTA01992938 (Boris Nikolic) and EFTA01852812 (Epstein). The site's wording is altered |
| Gates | "sex with Russian girls..." | No match found. Do not show as a quote until the document is found |
| Trump | all 22 entries | Not quotes. They are OWL's own descriptions, shown in quotation marks |
| Epstein, Maxwell | 3 entries | Partial phrase matches only. Check the wording and ids |

Several entries cite placeholder ids such as `EFTA[Jan30-2026]`. Use the ids above.

## Decisions for you

Which new people to add: the `x_` packs are read and ready. Decisions about private individuals are in `PRIVATE-NOTES.md` in the private bundle.

## Update after the local session (December 22, 2026)

Steps 0 to 3 below are done on this branch; step 4 (deploy) is not.

- **Quotes:** corrected in `data/persons-database.json` and `legacy.html` against the DOJ originals or the corpus text. The Kotick and Poole quotes were credited to the wrong people. The unsupported 4chan "3 days later" claim is removed. The Trump entries are now labelled as OWL's own notes.
- **Findings:** `tools/corpus/export_site.py` builds `data/document-reads.json` from the private `reads/findings.json`. It holds back FBI, police, grand jury, deposition and handwriting packs, four people whose presentation is undecided, and the `x_` packs, and writes them to the private `reads/review.html`. To release items after a person has read them, edit `HOLD_PACKS`, `HOLD_KIND` or `RELEASED` in that script and rerun it.
- **Checks:** all 376 published quotes match the corpus text. Opening a small sample of DOJ originals found one wrong note (EFTA02393469), now fixed.

## Next steps

0. **Fix the quotes** in the table above, in `data/persons-database.json`.
1. **Review, then put the findings on the site.** Planned design: in each person's dossier, a "What the documents show" section listing that pack's findings (date, kind, from and to, summary, the checked quote, the document id linked to the DOJ PDF, and the note). A new homepage section with one card per topic pack. Relabel the old "What the records and reporting say" lists as earlier summaries not yet matched to a document. Load `findings.json` the same way `js/site.js` loads `data/corpus-findings.json` (copy it to `data/document-reads.json`).
2. **Portraits.** For each person with no `photo` in `data/persons-database.json`, look for a freely licensed image on Wikimedia Commons, save it to `images/people/<id>.jpg`, and record `photo_source`. Staff and private people mostly have none; keep the initials tile for them.
3. **Spot-check** a sample of findings by opening the DOJ PDF (the `url` field). The quote check proves the words are in the OCR text, not that the OCR is right.
4. **Deploy from a clean export**, never from a folder that holds the corpus or the packs. The Netlify CLI uploads what is in the folder, whatever `.gitignore` says.

```bash
rm -rf ../owl-deploy && mkdir ../owl-deploy && git archive HEAD | tar -x -C ../owl-deploy
npx netlify-cli login
npx netlify-cli deploy --prod --dir ../owl-deploy --site 8d565501-1c5d-4b02-b731-30ecbf25242d
```

## Rebuilding the corpus locally

Needs about 30 GB free (the main database unpacks to 16 GB), Python 3 and curl. Run it from the repo root; it puts everything in `../owl-work`, outside the repo.

```bash
mkdir -p ../owl-work/corpus/meta && cd ../owl-work/corpus
REL=https://github.com/rhowardstone/Epstein-research-data/releases/download/v6
curl -fLO $REL/SHA256SUMS.txt
for p in aa ab ac; do curl -fLO $REL/ftc_v6_part_$p; done
sha256sum -c SHA256SUMS.txt --ignore-missing      # parts aa, ab, ac must say OK
cat ftc_v6_part_* | gunzip > full_text_corpus.db && rm ftc_v6_part_*
cd meta
for f in email_metadata page_classifications search_index handwriting_transcriptions deposition_transcripts; do curl -fLO $REL/$f.db.gz; done
(cd .. && grep -E 'email_metadata|page_classifications|search_index|handwriting|deposition' SHA256SUMS.txt) | sha256sum -c -
gunzip *.gz
```

On Windows, run this in WSL or Git Bash (`sha256sum`, `gunzip` and `cat` are needed).

## Using the scripts

All scripts are in `tools/corpus/` and read the corpus only (read-only SQLite). Set two variables, run from the repo root, and use `python3 -I` because the corpus is third-party data:

```bash
export OWL_CORPUS=$PWD/../owl-work/corpus OWL_READS=$PWD/../owl-work/reads   # unpack the private bundle into ../owl-work
python3 -I tools/corpus/q.py fts '"necker cup"' 10          # search page text
python3 -I tools/corpus/q.py doc EFTA02142631               # print one document
python3 -I tools/corpus/q.py sql email "select count(*) from emails"
python3 -I tools/corpus/build_packs.py [pack ids...]         # rebuild person packs into reads/packs/
python3 -I tools/corpus/build_topics.py                      # rebuild topic packs
python3 -I tools/corpus/verify.py                            # check reads/out/*.json quotes -> reads/verified.json
python3 -I tools/corpus/apply_audit.py                       # apply reads/audit/*.json -> reads/findings.json
```

To add a person: add an entry to `P` in `build_packs.py`, rebuild that pack, have it read under `INSTRUCTIONS.md`, write `reads/out/<pack>.json`, then run `verify.py`. Packs are sampled at random within each year, so a rebuild picks different documents unless the seed is kept.

## Cautions

- The corpus is a third-party index (rhowardstone/Epstein-research-data v6), checksums verified. Its document types, dates and sender names are automated and often wrong; the readers were told to trust the text over the index.
- Counts and samples are not the whole record: each pack holds 8 to 35 documents, chosen at random across years.
- Never commit or deploy the corpus or `reads/`: the raw text can name victims.
- The audit was done by AI reviewers. Have a person look over the FBI, police and grand jury packs before publishing them.
