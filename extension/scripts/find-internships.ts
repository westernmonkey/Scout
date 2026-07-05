import { buildAllCandidates } from "../src/background/queue-sources.ts";

async function main() {
  console.log("Finding US healthcare internships...\n");
  const result = await buildAllCandidates([]);
  const all = [...result.feeds, ...result.directAts, ...result.radar, ...result.manual];

  console.log("=== SCAN STATS ===");
  console.log(JSON.stringify(result.filterStats, null, 2));
  console.log(`\n=== FOUND ${all.length} INTERNSHIPS ===\n`);
  for (const c of all.slice(0, 50)) {
    console.log(`[${c.source}] ${c.company} | ${c.role}`);
    console.log(`  ${c.url}\n`);
  }
  if (all.length > 50) console.log(`... and ${all.length - 50} more`);
}

main().catch(console.error);
