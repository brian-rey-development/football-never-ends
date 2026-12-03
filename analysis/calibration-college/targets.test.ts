import { readFileSync } from "node:fs";
import { assert, describe, test } from "vitest";
import { loadTargets, type Targets } from "./targets.ts";

const REAL = readFileSync(new URL("./targets.json", import.meta.url), "utf8");

const without = (path: string) => {
	const root: unknown = JSON.parse(REAL);
	const keys = path.split(".");
	let node = root as Record<string, unknown>;
	for (const key of keys.slice(0, -1)) {
		node = node[key] as Record<string, unknown>;
	}
	delete node[keys.at(-1) ?? ""];
	return JSON.stringify(root);
};

const edited = (edit: (root: Targets) => void) => {
	const root = JSON.parse(REAL) as Targets;
	edit(root);
	return JSON.stringify(root);
};

const REQUIRED_PATHS = [
	"seasons.college",
	"seasons.outcome.last",
	"sources",
	"draft.ageShare.24plus",
	"draft.concentration.top25",
	"draft.decadePersistence",
	"draft.positionMixPersistence.programs",
	"draft.orderVsCareer.all",
	"draft.orderVsCareer.byPosition",
	"draft.outcomesByRound",
	"style.games",
	"style.passShare.logOddsSd",
	"style.margin.share21Plus",
	"style.teamScoringSd",
	"styleBySeason.2022",
	"styleBySeason.2021.margin",
];

describe("loadTargets", () => {
	test("accepts the committed targets.json", () => {
		assert.doesNotThrow(() => loadTargets());
	});

	test("rejects a file with a missing figure", () => {
		assert.throws(
			() => loadTargets('{"seasons":{},"sources":[],"draft":{},"style":{}}'),
			/targets\.json is invalid/,
		);
	});

	test.each(REQUIRED_PATHS)("rejects a file without %s", (path) => {
		assert.throws(() => loadTargets(without(path)), /targets\.json is invalid/);
	});

	test("rejects a draft with fewer than seven rounds of outcomes", () => {
		const text = edited((root) => {
			root.draft.outcomesByRound.pop();
		});
		assert.throws(() => loadTargets(text), /outcomesByRound/);
	});

	test("rejects style figures measured on no teams", () => {
		const text = edited((root) => {
			root.style.teams = 0;
		});
		assert.throws(() => loadTargets(text), /style\.teams/);
	});

	test("keeps a correlation that could not be computed as null", () => {
		const text = edited((root) => {
			root.draft.decadePersistence = null;
		});
		assert.isNull(loadTargets(text).draft.decadePersistence);
	});
});
