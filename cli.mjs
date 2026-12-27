#!/usr/bin/env node
import { handleVerify, handleBatchVerify, handleSearch, handleClimate } from "./worker.js";

const [, , cmd, ...args] = process.argv;

async function main() {
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(`SciPulse CLI — Open-Science Citation, Retraction & Climate Verifier
Usage:
  node cli.mjs verify <DOI|PMID|arXiv>
  node cli.mjs search <query> [--limit N] [--oa]
  node cli.mjs climate <lat> <lon>`);
    process.exit(0);
  }

  let res;
  if (cmd === "verify") {
    res = await handleVerify(args[0] || "");
  } else if (cmd === "batch") {
    res = await handleBatchVerify(args.join(","));
  } else if (cmd === "search") {
    const oa = args.includes("--oa") ? "true" : "false";
    const limIdx = args.indexOf("--limit");
    const limit = limIdx !== -1 ? args[limIdx + 1] : "5";
    const qParts = args.filter((a, i) => a !== "--oa" && a !== "--limit" && (limIdx === -1 || i !== limIdx + 1));
    res = await handleSearch(qParts.join(" "), limit, oa);
  } else if (cmd === "climate") {
    res = await handleClimate(args[0], args[1]);
  } else {
    console.error(`Unknown command: ${cmd}`);
    process.exit(1);
  }

  const text = await res.text();
  console.log(text);
  process.exit(res.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
