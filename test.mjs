import test from "node:test";
import assert from "node:assert/strict";
import worker, {
  normalizeDoi,
  detectIdentifier,
  buildBibtex,
  parseCrossrefWork,
  parseEuropePmcItem,
  mergePaperRecords,
  handleVerify,
  handleBatchVerify,
  handleSearch,
  handleClimate,
} from "./worker.js";

test("normalizeDoi strips prefixes and validates", () => {
  assert.equal(normalizeDoi("https://doi.org/10.1038/s41586-020-2649-2"), "10.1038/s41586-020-2649-2");
  assert.equal(normalizeDoi("DOI: 10.1126/science.abc1234"), "10.1126/science.abc1234");
  assert.equal(normalizeDoi("not-a-doi"), null);
});

test("detectIdentifier classifies DOI, PMID, arXiv, and unknown", () => {
  assert.deepEqual(detectIdentifier("10.1038/s41586-020-2649-2"), { type: "doi", value: "10.1038/s41586-020-2649-2" });
  assert.deepEqual(detectIdentifier("PMID: 32817558"), { type: "pmid", value: "32817558" });
  assert.deepEqual(detectIdentifier("arXiv:2303.08774v2"), { type: "arxiv", value: "2303.08774v2" });
  assert.equal(detectIdentifier("hello world").type, "unknown");
});

test("mergePaperRecords combines Crossref and EuropePMC and flags retractions", () => {
  const cr = parseCrossrefWork({
    DOI: "10.1000/test.1",
    title: ["Test Paper"],
    author: [{ given: "Jane", family: "Doe" }],
    "container-title": ["Nature"],
    published: { "date-parts": [[2024]] },
    "is-referenced-by-count": 42,
    "update-to": [{ type: "retraction" }],
  });
  const epmc = parseEuropePmcItem({
    doi: "10.1000/test.1",
    pmid: "12345678",
    pmcid: "PMC999999",
    title: "Test Paper",
    authorString: "Doe J.",
    journalTitle: "Nature",
    pubYear: "2024",
    citedByCount: 40,
    isOpenAccess: "Y",
    pubType: "journal article",
  });
  const merged = mergePaperRecords([cr, epmc]);
  assert.equal(merged.doi, "10.1000/test.1");
  assert.equal(merged.pmid, "12345678");
  assert.equal(merged.cited_by_count, 42);
  assert.equal(merged.is_retracted, true);
  assert.equal(merged.open_access.is_oa, true);
  assert.match(merged.open_access.pdf_url, /PMC999999/);
  assert.match(merged.bibtex, /@article\{jane2024_12345678/);
});

test("handleVerify rejects invalid identifier with 400", async () => {
  const res = await handleVerify("bad-id");
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.ok, false);
});

test("handleClimate rejects out-of-range coordinates with 400", async () => {
  const res = await handleClimate("999", "10");
  assert.equal(res.status, 400);
});

test("worker root endpoint returns service metadata and CORS", async () => {
  const res = await worker.fetch(new Request("https://example.workers.dev/health"));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "scipulse-api");
});

test("handleSearch deduplicates by DOI using mocked fetch", async () => {
  const mockFetch = async (url) => {
    if (url.includes("europepmc")) {
      return new Response(
        JSON.stringify({
          resultList: {
            result: [
              {
                doi: "10.1000/dup.1",
                pmid: "555555",
                title: "CRISPR Study",
                authorString: "Smith A.",
                journalTitle: "Cell",
                pubYear: "2025",
                isOpenAccess: "Y",
              },
            ],
          },
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        message: {
          items: [
            {
              DOI: "10.1000/dup.1",
              title: ["CRISPR Study"],
              "is-referenced-by-count": 12,
            },
          ],
        },
      }),
      { status: 200 }
    );
  };
  const res = await handleSearch("CRISPR", "5", "false", mockFetch);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.count, 1);
  assert.equal(body.results[0].cited_by_count, 12);
  assert.equal(body.results[0].pmid, "555555");
});

test("handleBatchVerify checks multiple DOIs and counts retractions", async () => {
  const mockFetch = async (url) => {
    if (url.includes("10.1000%2Fretracted.1")) {
      return new Response(
        JSON.stringify({
          message: {
            DOI: "10.1000/retracted.1",
            title: ["Retracted Study"],
            "update-to": [{ type: "retraction" }],
          },
        }),
        { status: 200 }
      );
    }
    if (url.includes("10.1000%2Fclean.1")) {
      return new Response(
        JSON.stringify({
          message: {
            DOI: "10.1000/clean.1",
            title: ["Clean Study"],
          },
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ resultList: { result: [] } }), { status: 200 });
  };
  const res = await handleBatchVerify("10.1000/retracted.1, 10.1000/clean.1", mockFetch);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.count, 2);
  assert.equal(body.retracted_count, 1);
});

test("handleVerify and handleBatchVerify reject oversized payloads with 400", async () => {
  const r1 = await handleVerify("10.1000/" + "a".repeat(250));
  assert.equal(r1.status, 400);
  const r2 = await handleBatchVerify("10.1000/a,".repeat(300));
  assert.equal(r2.status, 400);
});

test("worker serves /.well-known/x402 freemium discovery manifest", async () => {
  const res = await worker.fetch(new Request("https://scipulse.example/.well-known/x402"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.protocol, "x402");
  assert.equal(body.pricing_model, "freemium");
  assert.ok(Array.isArray(body.paid_tiers) && body.paid_tiers.length >= 1);
});
