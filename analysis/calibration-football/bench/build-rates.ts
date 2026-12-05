// Writes bench/rates.ts from targets.json, so the bench judges the same nflverse numbers the report compares with.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { writeGenerated } from "../generated.ts";
import { parseTargets } from "../targets.ts";
import { ratesSource } from "./ratesSource.ts";

const TARGETS = new URL("../targets.json", import.meta.url);
const OUTPUT = new URL("./rates.ts", import.meta.url);

const targets = parseTargets(JSON.parse(await readFile(TARGETS, "utf8")));
await writeGenerated(OUTPUT, ratesSource(targets));
console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
