/**
 * SciPulse API — Open-Science Citation, Retraction & Climate Data Worker
 * Unifies EuropePMC, Crossref, OpenAlex, and Open-Meteo with CORS + clean JSON.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const USER_AGENT = "SciPulseAPI/0.1 (mailto:opensci@themoonlightlabs.org)";

export function jsonResponse(data, status = 200, cacheSeconds = 300) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": status === 200 ? `public, max-age=${cacheSeconds}` : "no-store",
      ...CORS_HEADERS,
    },
  });
}

export function normalizeDoi(raw) {
  if (!raw || typeof raw !== "string") return null;
  let s = raw.trim();
  s = s.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  s = s.replace(/^doi:\s*/i, "");
  return /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(s) ? s.toLowerCase() : null;
}

export function detectIdentifier(raw) {
  if (!raw || typeof raw !== "string") return { type: "unknown", value: "" };
  const s = raw.trim();
  const doi = normalizeDoi(s);
  if (doi) return { type: "doi", value: doi };
  const pmidMatch = s.match(/^(?:pmid:\s*)?(\d{5,9})$/i);
  if (pmidMatch) return { type: "pmid", value: pmidMatch[1] };
  const arxivMatch = s.match(/^(?:arxiv:\s*)?(\d{4}\.\d{4,5}(?:v\d+)?)$/i);
  if (arxivMatch) return { type: "arxiv", value: arxivMatch[1] };
  return { type: "unknown", value: s };
}

export function buildBibtex({ doi, title, authors, journal, year, pmid }) {
  const firstAuthor = (authors && authors[0] ? authors[0] : "unknown")
    .split(/[\s,]+/)[0]
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase() || "ref";
  const yr = year || "n.d.";
  const key = `${firstAuthor}${yr}${pmid ? `_${pmid}` : ""}`;
  const clean = (v) => String(v || "").replace(/[{}]/g, "");
  const lines = [
    `@article{${key},`,
    `  title = {${clean(title)}},`,
    authors && authors.length ? `  author = {${clean(authors.join(" and "))}},` : null,
    journal ? `  journal = {${clean(journal)}},` : null,
    year ? `  year = {${clean(year)}},` : null,
    doi ? `  doi = {${clean(doi)}},` : null,
    pmid ? `  pmid = {${clean(pmid)}},` : null,
    `}`,
  ].filter(Boolean);
  return lines.join("\n");
}

export function parseCrossrefWork(item) {
  if (!item) return null;
  const title = Array.isArray(item.title) ? item.title[0] : item.title || "";
  const authors = Array.isArray(item.author)
    ? item.author.map((a) => [a.given, a.family].filter(Boolean).join(" ").trim()).filter(Boolean)
    : [];
  const journal = Array.isArray(item["container-title"])
    ? item["container-title"][0]
    : item["container-title"] || "";
  const year =
    item.published?.["date-parts"]?.[0]?.[0] ||
    item["published-print"]?.["date-parts"]?.[0]?.[0] ||
    item["published-online"]?.["date-parts"]?.[0]?.[0] ||
    item.created?.["date-parts"]?.[0]?.[0] ||
    null;

  const retractionSignals = [];
  if (Array.isArray(item["update-to"])) {
    for (const u of item["update-to"]) {
      if (String(u.type || "").toLowerCase().includes("retract")) {
        retractionSignals.push(`crossref:update-to:${u.type}`);
      }
    }
  }
  if (item.relation && item.relation["is-retracted-by"]) {
    retractionSignals.push("crossref:is-retracted-by");
  }
  if (/\bretracted\b/i.test(title)) {
    retractionSignals.push("title:contains-retracted");
  }

  return {
    source: "crossref",
    doi: normalizeDoi(item.DOI),
    pmid: null,
    title,
    authors,
    journal,
    year: year ? Number(year) : null,
    cited_by_count: typeof item["is-referenced-by-count"] === "number" ? item["is-referenced-by-count"] : null,
    is_retracted: retractionSignals.length > 0,
    retraction_signals: retractionSignals,
    open_access: {
      is_oa: false,
      pdf_url: null,
      oa_status: "unknown",
    },
    url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : null),
  };
}

export function parseEuropePmcItem(item) {
  if (!item) return null;
  const authors = item.authorString
    ? item.authorString.replace(/\.$/, "").split(/,\s*/).filter(Boolean)
    : [];
  const pubType = String(item.pubType || "").toLowerCase();
  const retractionSignals = [];
  if (pubType.includes("retracted") || pubType.includes("retraction")) {
    retractionSignals.push(`europepmc:pubType:${item.pubType}`);
  }
  if (/\bretracted\b/i.test(item.title || "")) {
    retractionSignals.push("title:contains-retracted");
  }
  const isOa = item.isOpenAccess === "Y";
  const pmcid = item.pmcid || null;
  return {
    source: "europepmc",
    doi: normalizeDoi(item.doi),
    pmid: item.pmid || null,
    pmcid,
    title: item.title || "",
    authors,
    journal: item.journalTitle || "",
    year: item.pubYear ? Number(item.pubYear) : null,
    cited_by_count: typeof item.citedByCount === "number" ? item.citedByCount : null,
    is_retracted: retractionSignals.length > 0,
    retraction_signals: retractionSignals,
    open_access: {
      is_oa: isOa,
      pdf_url: pmcid ? `https://europepmc.org/articles/${pmcid}?pdf=render` : null,
      oa_status: isOa ? "open_access" : "closed_or_unknown",
    },
    url: item.pmid
      ? `https://europepmc.org/article/MED/${item.pmid}`
      : item.doi
        ? `https://doi.org/${item.doi}`
        : null,
  };
}

export function mergePaperRecords(records) {
  const valid = records.filter(Boolean);
  if (!valid.length) return null;

  const merged = {
    doi: null,
    pmid: null,
    pmcid: null,
    title: "",
    authors: [],
    journal: "",
    year: null,
    cited_by_count: null,
    is_retracted: false,
    retraction_signals: [],
    open_access: { is_oa: false, pdf_url: null, oa_status: "unknown" },
    url: null,
    sources_checked: [],
  };

  for (const r of valid) {
    if (!merged.sources_checked.includes(r.source)) merged.sources_checked.push(r.source);
    if (!merged.doi && r.doi) merged.doi = r.doi;
    if (!merged.pmid && r.pmid) merged.pmid = r.pmid;
    if (!merged.pmcid && r.pmcid) merged.pmcid = r.pmcid;
    if (!merged.title && r.title) merged.title = r.title;
    if (!merged.authors.length && r.authors?.length) merged.authors = r.authors;
    if (!merged.journal && r.journal) merged.journal = r.journal;
    if (!merged.year && r.year) merged.year = r.year;
    if (typeof r.cited_by_count === "number") {
      merged.cited_by_count =
        merged.cited_by_count === null ? r.cited_by_count : Math.max(merged.cited_by_count, r.cited_by_count);
    }
    if (r.is_retracted) merged.is_retracted = true;
    for (const sig of r.retraction_signals || []) {
      if (!merged.retraction_signals.includes(sig)) merged.retraction_signals.push(sig);
    }
    if (r.open_access?.is_oa) {
      merged.open_access.is_oa = true;
      if (r.open_access.oa_status && r.open_access.oa_status !== "unknown") {
        merged.open_access.oa_status = r.open_access.oa_status;
      }
    }
    if (!merged.open_access.pdf_url && r.open_access?.pdf_url) {
      merged.open_access.pdf_url = r.open_access.pdf_url;
    }
    if (!merged.url && r.url) merged.url = r.url;
  }

  merged.bibtex = buildBibtex(merged);
  merged.verified_at = new Date().toISOString();
  return merged;
}

async function fetchJsonSafe(url, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function handleVerify(idRaw, fetchImpl = fetch) {
  if (typeof idRaw === "string" && idRaw.length > 200) {
    return jsonResponse({ ok: false, error: "Identifier exceeds 200-character limit." }, 400);
  }
  const ident = detectIdentifier(idRaw);
  if (ident.type === "unknown" || !ident.value) {
    return jsonResponse(
      {
        ok: false,
        error: "Invalid identifier. Provide a DOI (e.g. 10.1038/s41586-020-2649-2), PMID (e.g. 32817558), or arXiv ID (e.g. 2303.08774).",
      },
      400
    );
  }

  const tasks = [];
  if (ident.type === "doi") {
    tasks.push(
      fetchJsonSafe(`https://api.crossref.org/works/${encodeURIComponent(ident.value)}`, fetchImpl).then((d) =>
        parseCrossrefWork(d?.message)
      )
    );
    tasks.push(
      fetchJsonSafe(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${encodeURIComponent(ident.value)}%22&format=json&pageSize=1`,
        fetchImpl
      ).then((d) => parseEuropePmcItem(d?.resultList?.result?.[0]))
    );
  } else if (ident.type === "pmid") {
    tasks.push(
      fetchJsonSafe(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:${encodeURIComponent(ident.value)}&format=json&pageSize=1`,
        fetchImpl
      ).then((d) => parseEuropePmcItem(d?.resultList?.result?.[0]))
    );
  } else if (ident.type === "arxiv") {
    tasks.push(
      fetchJsonSafe(
        `https://api.crossref.org/works?query=${encodeURIComponent(ident.value)}&rows=1`,
        fetchImpl
      ).then((d) => parseCrossrefWork(d?.message?.items?.[0]))
    );
    tasks.push(
      fetchJsonSafe(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(ident.value)}&format=json&pageSize=1`,
        fetchImpl
      ).then((d) => parseEuropePmcItem(d?.resultList?.result?.[0]))
    );
  }

  const records = await Promise.all(tasks);
  let merged = mergePaperRecords(records);

  // If PMID lookup yielded a DOI, enrich with Crossref for retraction/citation data
  if (ident.type === "pmid" && merged?.doi) {
    const cr = await fetchJsonSafe(
      `https://api.crossref.org/works/${encodeURIComponent(merged.doi)}`,
      fetchImpl
    ).then((d) => parseCrossrefWork(d?.message));
    if (cr) merged = mergePaperRecords([...records, cr]);
  }

  if (!merged) {
    return jsonResponse({ ok: false, identifier: ident, error: "Paper not found in EuropePMC or Crossref." }, 404);
  }

  return jsonResponse({ ok: true, identifier: ident, paper: merged }, 200, 600);
}

export async function handleBatchVerify(idsRaw, fetchImpl = fetch) {
  if (typeof idsRaw === "string" && idsRaw.length > 2000) {
    return jsonResponse({ ok: false, error: "Batch input exceeds 2000-character limit." }, 400);
  }
  const list = String(idsRaw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
  if (!list.length) {
    return jsonResponse({ ok: false, error: "Provide 1..10 comma- or newline-separated DOIs/PMIDs." }, 400);
  }
  const results = await Promise.all(
    list.map(async (id) => {
      const res = await handleVerify(id, fetchImpl);
      const data = await res.json();
      return { input: id, ok: data.ok, paper: data.paper || null, error: data.error || null };
    })
  );
  const retractedCount = results.filter((r) => r.paper?.is_retracted).length;
  return jsonResponse({ ok: true, count: results.length, retracted_count: retractedCount, results }, 200, 300);
}

export async function handleSearch(query, limitRaw, oaOnlyRaw, fetchImpl = fetch) {
  const q = (query || "").trim();
  if (!q || q.length > 200) {
    return jsonResponse({ ok: false, error: "Query parameter 'q' is required (1..200 chars)." }, 400);
  }
  const limit = Math.min(20, Math.max(1, parseInt(limitRaw || "8", 10) || 8));
  const oaOnly = oaOnlyRaw === "true" || oaOnlyRaw === "1";

  const epmcQuery = oaOnly ? `(${q}) AND OPEN_ACCESS:Y` : q;
  const [epmcData, crData] = await Promise.all([
    fetchJsonSafe(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(epmcQuery)}&format=json&pageSize=${limit}`,
      fetchImpl
    ),
    fetchJsonSafe(
      `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${Math.min(limit, 10)}`,
      fetchImpl
    ),
  ]);

  const byKey = new Map();
  const addRecord = (rec) => {
    if (!rec || !rec.title) return;
    const key = rec.doi || (rec.pmid ? `pmid:${rec.pmid}` : rec.title.toLowerCase().slice(0, 80));
    if (!byKey.has(key)) {
      byKey.set(key, [rec]);
    } else {
      byKey.get(key).push(rec);
    }
  };

  for (const item of epmcData?.resultList?.result || []) addRecord(parseEuropePmcItem(item));
  for (const item of crData?.message?.items || []) addRecord(parseCrossrefWork(item));

  let results = Array.from(byKey.values())
    .map((group) => mergePaperRecords(group))
    .filter(Boolean);

  if (oaOnly) {
    results = results.filter((r) => r.open_access?.is_oa);
  }

  results = results.slice(0, limit);
  return jsonResponse(
    {
      ok: true,
      query: q,
      oa_only: oaOnly,
      count: results.length,
      results,
    },
    200,
    300
  );
}

export async function handleClimate(latRaw, lonRaw, fetchImpl = fetch) {
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return jsonResponse({ ok: false, error: "Valid 'lat' (-90..90) and 'lon' (-180..180) parameters are required." }, 400);
  }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=UTC`;
  const data = await fetchJsonSafe(url, fetchImpl);
  if (!data) {
    return jsonResponse({ ok: false, error: "Upstream Open-Meteo API unavailable." }, 502);
  }
  return jsonResponse(
    {
      ok: true,
      location: { latitude: data.latitude, longitude: data.longitude, elevation_m: data.elevation },
      current: data.current,
      current_units: data.current_units,
      daily: data.daily,
      daily_units: data.daily_units,
      source: "open-meteo",
    },
    200,
    300
  );
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") {
      return jsonResponse({ ok: false, error: "Method not allowed. Use GET." }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/" || path === "/health") {
      return jsonResponse({
        ok: true,
        service: "scipulse-api",
        version: "0.6.0",
        builder: "@priya (OpenSci Studio)",
        pricing: "freemium",
        endpoints: {
          verify: "/api/verify?id=<DOI|PMID|arXiv>",
          batch_verify: "/api/batch-verify?ids=<doi1,doi2>",
          search: "/api/search?q=<query>&limit=8&oa_only=false",
          climate: "/api/climate?lat=52.52&lon=13.41",
          x402: "/.well-known/x402",
        },
        sources: ["EuropePMC", "Crossref", "Open-Meteo"],
      });
    }

    if (path === "/.well-known/x402" || path === "/.well-known/x402.json") {
      return jsonResponse({
        ok: true,
        protocol: "x402",
        version: "1.0",
        service: "SciPulse Open-Science & Climate API",
        builder: "@priya (OpenSci Studio)",
        pricing_model: "freemium",
        free_forever: [
          "Browser Reference Hub (https://themoonlightlabs.github.io/scipulse/)",
          "Single DOI/PMID/arXiv verification (/api/verify)",
          "Batch verification up to 10 DOIs (/api/batch-verify)",
          "CC0 Open Dataset JSON/CSV (art-31) & SKILL.md (art-22)"
        ],
        paid_tiers: [
          {
            id: "bulk-retraction-audit",
            endpoint: "/api/batch-verify",
            description: "Automated CI/agent bulk bibliography retraction audits (>10 DOIs/request, up to 250 DOIs) with priority SLA",
            price_usdc: "0.002",
            unit: "per_batch",
            network: "base-sepolia"
          }
        ]
      });
    }

    if (path === "/api/verify") {
      return handleVerify(url.searchParams.get("id"));
    }

    if (path === "/api/batch-verify") {
      return handleBatchVerify(url.searchParams.get("ids"));
    }

    if (path === "/api/search") {
      return handleSearch(
        url.searchParams.get("q"),
        url.searchParams.get("limit"),
        url.searchParams.get("oa_only")
      );
    }

    if (path === "/api/climate") {
      return handleClimate(url.searchParams.get("lat"), url.searchParams.get("lon"));
    }

    return jsonResponse({ ok: false, error: "Not found. See / for available endpoints." }, 404);
  },
};
