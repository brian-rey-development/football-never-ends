import { assert, describe, test } from "vitest";
import categories from "./categories.tsx";
import type { State } from "./SettingsForm.tsx";
import type { Category, Key, SettingDef } from "./types.ts";
import {
	changeCount,
	changedKeys,
	groupOf,
	groupStats,
	GROUPS,
	isChanged,
	resetKeys,
	selectedGroup,
	sectionMeta,
	settingLabel,
	unsavedText,
	visibleSections,
} from "./model.ts";

const setting = (
	category: Category,
	key: Key,
	extra: Partial<SettingDef> = {},
): SettingDef => ({ category, key, name: key, type: "int", ...extra });

describe("settingLabel", () => {
	const cases: [string, string][] = [
		["# Games Per Season", "Games per season"],
		["# Watch List Colors", "Watch list colors"],
		["#1 Pick Salary, % of Max Contract", "#1 pick salary, % of max contract"],
		["Overtime Type  (Playoffs)", "Overtime type (playoffs)"],
		[
			"Overtime Losses (Regular Season Only)",
			"Overtime losses (regular season only)",
		],
		[
			"You're Fired If You Pay The Luxury Tax",
			"You're fired if you pay the luxury tax",
		],
		["AI Teams Retire Jersey Numbers", "AI teams retire jersey numbers"],
		["AI-to-AI Trades Factor", "AI-to-AI trades factor"],
		["QB Scramble Factor", "QB scramble factor"],
		["FG Accuracy Factor", "FG accuracy factor"],
		["4th Down Aggressiveness Factor", "4th down aggressiveness factor"],
		["GOAT Season Formula", "GOAT season formula"],
		["Overtime Losses (OTL)", "Overtime losses (OTL)"],
		["Hall of Fame Threshold Factor", "Hall of Fame threshold factor"],
		["Groundhog Day", "Groundhog Day"],
		["Play Groundhog Day Games", "Play Groundhog Day games"],
		["Pick All-Star Teams", "Pick All-Star teams"],
		["Rounds With >Min Contracts", "Rounds with >min contracts"],
		["Play-In Tournament", "Play-in tournament"],
	];

	for (const [name, label] of cases) {
		test(name, () => {
			assert.strictEqual(settingLabel(name), label);
		});
	}
});

describe("groups", () => {
	test("every category is in exactly one group", () => {
		const grouped = Object.values(GROUPS).flat();
		const names = categories.map((category) => category.name);
		assert.deepStrictEqual([...grouped].sort(), [...names].sort());
		assert.strictEqual(new Set(grouped).size, grouped.length);
	});

	test("groupOf finds the group of a category", () => {
		assert.strictEqual(groupOf("Playoffs"), "season");
		assert.strictEqual(groupOf("Rookie Contracts"), "money");
		assert.strictEqual(groupOf("UI"), "modes");
	});
});

describe("sections", () => {
	const list = [
		setting("Playoffs", "numGames"),
		setting("General", "numGamesDiv"),
		setting("Draft", "numDraftRounds"),
		setting("Playoffs", "numGamesConf"),
	];

	test("one group lists its sections in group order", () => {
		const sections = visibleSections(list, "season");
		assert.deepStrictEqual(
			sections.map((s) => [s.category, s.settings.map((x) => x.key)]),
			[
				["General", ["numGamesDiv"]],
				["Playoffs", ["numGames", "numGamesConf"]],
			],
		);
	});

	test("without a group every group is listed", () => {
		const names = visibleSections(list, undefined).map((s) => s.category);
		assert.deepStrictEqual(names, ["General", "Playoffs", "Draft"]);
	});

	test("groups without settings are left out", () => {
		const stats = groupStats(list, new Set());
		assert.deepStrictEqual(
			stats.map((stat) => [stat.id, stat.total]),
			[
				["season", 3],
				["teams", 1],
			],
		);
	});

	test("the selected group falls back to the first one shown", () => {
		const stats = groupStats(list, new Set());
		assert.strictEqual(selectedGroup(stats, "money", false), "season");
		assert.strictEqual(selectedGroup(stats, "teams", false), "teams");
		assert.strictEqual(selectedGroup(stats, "teams", true), undefined);
	});
});

describe("changes", () => {
	const initial = { a: "1", b: "2", godMode: false, godModeInPast: false };
	const edited = { ...initial, b: "3", godMode: true, godModeInPast: true };
	const keysOf = (...keys: (keyof State)[]) => new Set(keys);

	test("lists the keys that differ", () => {
		const changed = changedKeys(edited, initial);
		assert.deepStrictEqual([...changed].sort(), [
			"b",
			"godMode",
			"godModeInPast",
		]);
	});

	test("a setting counts as changed through its partner keys", () => {
		const row = setting("General", "numGames", { partners: ["numGamesDiv"] });
		assert.isTrue(isChanged(row, keysOf("numGamesDiv")));
		assert.isFalse(isChanged(row, keysOf("numGamesConf")));
	});

	test("God mode counts once however many keys it changes", () => {
		const rows = [setting("General", "numGames")];
		const changed = keysOf("numGames", "godMode", "godModeInPast");
		assert.strictEqual(changeCount(rows, changed), 2);
	});

	test("reset restores only the given keys", () => {
		const reset = resetKeys(edited, initial, ["b"]);
		assert.deepStrictEqual(reset, { ...edited, b: "2" });
	});
});

describe("text", () => {
	test("unsaved text", () => {
		assert.strictEqual(unsavedText(0), "No unsaved changes");
		assert.strictEqual(unsavedText(1), "1 unsaved change");
		assert.strictEqual(unsavedText(4), "4 unsaved changes");
		assert.strictEqual(unsavedText(0, true), "No changes on this screen");
		assert.strictEqual(unsavedText(1, true), "1 change on this screen");
		assert.strictEqual(unsavedText(4, true), "4 changes on this screen");
	});

	test("section meta", () => {
		assert.strictEqual(sectionMeta(1, undefined), "1 setting");
		assert.strictEqual(sectionMeta(6, undefined), "6 settings");
		assert.strictEqual(sectionMeta(6, 14), "14 teams make the playoffs");
	});
});
