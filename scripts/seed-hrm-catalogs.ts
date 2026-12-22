/**
 * Idempotently seeds Ministry HRM positions and teaching disciplines into the database
 * from a local exported `all-units-full.json` file (kept out of git under local-data/).
 *
 * Usage:
 *   node --env-file=.env --import tsx scripts/seed-hrm-catalogs.ts [path-to-all-units-full.json]
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pool } from "@/core/db";
import {
  ensureHrmCatalogs,
  extractHrmCatalogsFromPayload,
  type RawHrmFullPayload,
} from "@/modules/ingestion/hrm-catalogs";

async function main() {
  const inputPath = resolve(
    process.argv[2] ?? "local-data/1405-chamestan/all-units-full.json"
  );
  const raw = await readFile(inputPath, "utf8");
  const payload = JSON.parse(raw) as RawHrmFullPayload;

  const extracted = extractHrmCatalogsFromPayload(payload);
  const result = await ensureHrmCatalogs(extracted);

  console.log(
    JSON.stringify(
      {
        inputPath,
        totalExtractedPositions: extracted.positions.length,
        totalExtractedDisciplines: extracted.disciplines.length,
        positionsInserted: result.positionsInserted,
        positionsExisting: result.positionsExisting,
        disciplinesInserted: result.disciplinesInserted,
        disciplinesExisting: result.disciplinesExisting,
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
