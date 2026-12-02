import { writeFile } from "node:fs/promises";
import {
	buildReference,
	fetchGamesCsv,
	serializeReference,
} from "./nflReference.ts";

const OUTPUT_PATH = "tools/gm-harness/data/nfl-wins.json";

const ref = buildReference(await fetchGamesCsv());
const today = new Date().toISOString().slice(0, 10);
await writeFile(OUTPUT_PATH, serializeReference(ref, today));
console.log(
	`seasons ${ref.firstSeason}-${ref.lastSeason}, winSpread ${ref.winSpread}, winPersistence ${ref.winPersistence}`,
);
