import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildAllCandidates } from "../src/background/queue-sources.ts";

async function main() {
  console.log("Finding internships at your 61 target companies...\n");
  const result = await buildAllCandidates([]);
  const all = [...result.simplify, ...result.directAts, ...result.radar, ...result.manual];

  console.log("=== SCAN STATS ===");
  console.log(JSON.stringify(result.filterStats, null, 2));

  console.log(`\n=== FOUND ${all.length} INTERNSHIPS ===\n`);
  for (const c of all) {
    console.log(`[${c.source}] ${c.company}`);
    console.log(`  ${c.role}`);
    console.log(`  ${c.url}\n`);
  }

  const outPath = resolve("scripts/internship-results.json");
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        scannedAt: new Date().toISOString(),
        filterStats: result.filterStats,
        internships: all,
      },
      null,
      2,
    ),
  );
  console.log(`Saved results to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
