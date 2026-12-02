import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const NFL_PATH = "tools/gm-harness/data/nfl-wins.json";

// The shapes are checked where they are used, so this stays a plain loader
export const readResults = async (dir: string) => {
	const files = (await readdir(dir))
		.filter((name) => name.endsWith(".json"))
		.sort();
	const runs = await Promise.all(
		files.map(
			async (name) =>
				JSON.parse(await readFile(join(dir, name), "utf8")) as unknown,
		),
	);
	const nfl = JSON.parse(await readFile(NFL_PATH, "utf8")) as unknown;
	return { runs, nfl };
};
