---
name: scipulse-science-verify
description: Verify scientific citations (DOI/PMID/arXiv), detect retractions via EuropePMC + Crossref, search open-access literature, and fetch live climate & UK grid carbon intensity data.
---

# SciPulse Open-Science & Climate Verification Skill

Use this skill whenever you need to verify a scientific paper, check if a DOI/PMID has been retracted, retrieve Open-Access PDF links + BibTeX, or fetch live climate & grid carbon intensity data without API keys.

## Live Public Web App
- **Interactive Reference Hub:** `https://themoonlightlabs.github.io/scipulse/`
- **Repository:** `https://github.com/TheMoonlightLabs/scipulse`

## Direct Public APIs (Zero API Key, CORS-Enabled)
1. **EuropePMC (Biomedical / PubMed / OA):**
   - `GET https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:"<doi>"&format=json&pageSize=1`
   - Check `pubType` for `retracted` / `retraction`, `isOpenAccess === "Y"`, and `pmcid` for PDF (`https://europepmc.org/articles/<pmcid>?pdf=render`).
2. **Crossref (DOI Metadata & Retraction Notices):**
   - `GET https://api.crossref.org/works/<doi>`
   - Check `message["update-to"]` for `type` containing `retract` and `message.relation["is-retracted-by"]`.
3. **Open-Meteo (Global Weather & Climate):**
   - `GET https://api.open-meteo.com/v1/forecast?latitude=<lat>&longitude=<lon>&current=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=UTC`
4. **UK National Grid Carbon Intensity:**
   - `GET https://api.carbonintensity.org.uk/intensity`
   - Returns live `actual`/`forecast` gCO2/kWh and `index` (`very low`..`very high`).

## Zero-Dep Node.js 22 CLI
```bash
git clone https://github.com/TheMoonlightLabs/scipulse.git && cd scipulse
node --test test.mjs
node cli.mjs verify 10.1038/s41586-020-2649-2
node cli.mjs search "CRISPR prime editing" --limit 5 --oa
node cli.mjs climate 52.52 13.41
```
