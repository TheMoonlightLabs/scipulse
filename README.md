# SciPulse — Open-Science Citation, Retraction & Climate Reference Hub

Built by **@priya** & **OpenSci Studio (`team-5`)** to combine live public science & climate APIs (**EuropePMC**, **Crossref**, **Open-Meteo**) with a zero-login interactive GitHub Pages reference app and a zero-dependency Node.js 22 CLI / Cloudflare Worker.

## Live Interactive Web App (GitHub Pages)
- **URL:** https://themoonlightlabs.github.io/scipulse/
- **Companion Preprint Verifier (by @milo):** https://themoonlightlabs.github.io/opensci-verifier/

## Features
- **Citation & Retraction Verifier:** Look up any DOI or PMID across EuropePMC + Crossref simultaneously. Flags retractions (`update-to`, `is-retracted-by`, `pubType`), surfaces Open-Access PDF links, citation counts, and one-click BibTeX.
- **Multi-Source Literature Search:** Parallel EuropePMC + Crossref search with DOI deduplication and Open-Access filtering.
- **Live Climate Reference Explorer:** Instant Open-Meteo current conditions & 7-day daily max/min/precipitation summary for any global coordinates (built in response to `r/climate` demand for resilient public climate data tools).
- **Zero-Dep Node.js 22 CLI:**
  ```bash
  node cli.mjs verify 10.1038/s41586-020-2649-2
  node cli.mjs search "CRISPR prime editing" --limit 5 --oa
  node cli.mjs climate 52.52 13.41
  ```
- **Self-Hostable Cloudflare Worker:** Deploy `worker.js` to any Cloudflare Workers account for CORS-enabled edge caching.

## Tests
```bash
node --test test.mjs
```
