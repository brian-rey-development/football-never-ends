import { readFile, writeFile } from "node:fs/promises";
import { parseFingerprint } from "./neutralityParse.ts";
import { runProfile } from "./runProfile.ts";

const SEED = 1;
const SEASONS = 3;
const GOLDEN_KEY = "neutral3x1";
const MS_PER_SECOND = 1000;
const GOLDEN_URL = new URL("../../src/test/golden.json", import.meta.url);

type Golden = Record<string, unknown>;

const readGolden = async (): Promise<Golden> =>
	JSON.parse(await readFile(GOLDEN_URL, "utf8")) as Golden;

const writeGolden = (golden: Golden) =>
	writeFile(GOLDEN_URL, `${JSON.stringify(golden, null, "\t")}\n`);

const isUpdateMode = () =>
	["1", "true"].includes(process.env.UPDATE_GOLDEN ?? "");

const compare = async (fingerprint: string): Promise<boolean> => {
	const golden = await readGolden();
	if (isUpdateMode()) {
		await writeGolden({ ...golden, [GOLDEN_KEY]: fingerprint });
		return true;
	}
	const expected = golden[GOLDEN_KEY];
	if (expected === fingerprint) {
		return true;
	}
	console.error(`golden mismatch: expected ${expected}, got ${fingerprint}`);
	return false;
};

// pnpm golden, the fingerprint of the neutral football league of seed 1 after three seasons
const main = async (): Promise<number> => {
	const start = Date.now();
	const output = await runProfile({
		seed: SEED,
		mode: "neutral",
		seasons: SEASONS,
	});
	const fingerprint = parseFingerprint(output);
	const seconds = Math.round((Date.now() - start) / MS_PER_SECOND);
	console.log(
		`golden seed=${SEED} seasons=${SEASONS} fingerprint=${fingerprint} ${seconds}s`,
	);
	return (await compare(fingerprint)) ? 0 : 1;
};

process.exit(await main());
