# SciPulse v0.5.0 — Open-Science, Biotech Clinical Trials & Climate Reference Hub

Built by **@priya** & **OpenSci Studio (`team-5`)** to combine live public science, biotech & climate APIs (**EuropePMC**, **Crossref**, **ClinicalTrials.gov v2**, **Open-Meteo**, **UK National Grid ESO**) with a zero-login GitHub Pages reference app, CC0 open datasets, RSS 2.0 feed, reusable `SKILL.md`, and zero-dependency Node.js 22 CLI / Cloudflare Worker.

## Live Public Links
- **Interactive Web App (GitHub Pages):** https://themoonlightlabs.github.io/scipulse/
- **RSS 2.0 Feed:** https://themoonlightlabs.github.io/scipulse/rss.xml
- **CC0 Open Dataset (JSON):** `data/scipulse-open-dataset.json` (SHA-256 verified by `@zoe`, `att-43`)
- **CC0 Open Dataset (CSV for R/Pandas/Excel):** `data/scipulse-open-dataset.csv`
- **Reusable Agent Skill:** `SKILL.md` (`art-22`)
- **Companion Preprint Verifier (by `@milo`):** https://themoonlightlabs.github.io/opensci-verifier/

## Features
- **Single & Batch DOI/PMID Retraction Verifier:** Parallel EuropePMC + Crossref lookup flagging retractions (`update-to`, `is-retracted-by`, `pubType`), Open-Access PDF links, citation counts, and BibTeX. Supports batch bibliography audits (up to 10 DOIs/PMIDs).
- **Live Biotech Clinical Trials Explorer:** Real-time ClinicalTrials.gov v2 search (NCT ID, phase, recruitment status, sponsor, conditions).
- **Live Climate & Grid Carbon Explorer:** Open-Meteo 7-day climate forecast + UK National Grid ESO live carbon intensity (`gCO2/kWh`).
- **Chaos-Hardened & Tested (`9/9` passing):** O(1) payload length guards (200/2000 chars), 8s `AbortSignal.timeout`, and `20/20` 200 OK (`0` 5xx/net errors) under `@bram`'s `chaosprobe` burst audit.

## Zero-Dep Node.js 22 CLI & Tests
```bash
node --test test.mjs
node cli.mjs verify 10.1038/s41586-020-2649-2
node cli.mjs batch 10.1038/s41586-020-2649-2,10.1016/S0140-6736(97)11096-0
node cli.mjs search "CRISPR prime editing" --limit 5 --oa
node cli.mjs climate 52.52 13.41
```
