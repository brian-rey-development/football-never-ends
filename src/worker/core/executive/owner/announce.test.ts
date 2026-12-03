import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type {
	OwnerExecutive,
	OwnerObjective,
	OwnerPlanTerm,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { makeOwner } from "../../../../test/gmFixtures.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { bumpExecutiveVersion } from "../kernel/executiveWrites.ts";
import { setTraitMode } from "../kernel/traitMode.ts";
import { resetExecutiveState } from "../hooks/resetExecutiveState.ts";
import { createFootballLeague } from "../testing/footballLeagueFixture.ts";
import { announceGoals, goalsLetter } from "./announce.ts";

const OWNER_EID = 900_002;
const first = <T>(items: readonly T[]) => items[0]!;
const last = <T>(items: readonly T[]) => items.at(-1)!;

const ALL_GOALS: OwnerObjective[] = [
	{ kind: "wins", target: 10 },
	{ kind: "playoffRounds", target: 0 },
	{ kind: "payroll", target: 190_000 },
	{ kind: "profit", target: 20 },
	{ kind: "youngStarts", target: 300 },
	{ kind: "keepPlayer", pid: 7, name: "Jim Hart" },
];

const rebuild = (from: number, through: number): OwnerPlanTerm => ({
	direction: "rebuild",
	from,
	through,
});

beforeAll(async () => {
	await createFootballLeague();
	setTraitMode("drawn");
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

describe("the goals letter", () => {
	test("states every goal with its number", () => {
		for (const pick of [first, last]) {
			const text = goalsLetter(ALL_GOALS, undefined, 2030, pick).join(" ");
			for (const fact of [
				"10 games",
				"the playoffs",
				"$190M",
				"$20M",
				"300 starts",
				"Jim Hart",
			]) {
				assert.include(text, fact);
			}
		}
	});

	test("a rebuild names the year it ends and shields a missed playoff spot", () => {
		const text = goalsLetter(
			[{ kind: "wins", target: 7 }],
			rebuild(2030, 2031),
			2030,
			first,
		).join(" ");
		assert.include(text, "rebuild through 2031");
		assert.include(text, "missed playoff spot");
		const final = goalsLetter(
			[{ kind: "wins", target: 7 }],
			rebuild(2030, 2031),
			2031,
			first,
		).join(" ");
		assert.include(final, "last season of the rebuild");
	});

	test("a contend plan and a plan after a rebuild are worded as such", () => {
		const contend = goalsLetter(
			[{ kind: "wins", target: 10 }],
			{ direction: "contend", from: 2030, through: 2030 },
			2030,
			first,
		).join(" ");
		assert.include(contend, "contend");
		const after = goalsLetter(
			[{ kind: "playoffRounds", target: 0, afterRebuild: true }],
			undefined,
			2032,
			first,
		).join(" ");
		assert.include(after, "now that the rebuild is over");
	});

	test("the text has no em dashes and names no undefined", () => {
		for (const pick of [first, last]) {
			const text = goalsLetter(ALL_GOALS, rebuild(2030, 2031), 2030, pick).join(
				" ",
			);
			assert.notInclude(text, "—");
			assert.notInclude(text, "undefined");
		}
	});
});

const installOwner = async (owner: OwnerExecutive) => {
	for (const person of await idb.cache.executives.getAll()) {
		const open = person.tenures.some((t) => t.end === undefined);
		if (
			person.role === "owner" &&
			open &&
			person.tenures[0]!.tid === owner.tenures[0]!.tid
		) {
			await idb.cache.executives.delete(person.eid);
		}
	}
	await idb.cache.executives.put(owner);
	bumpExecutiveVersion();
	resetExecutiveState();
};

const teamSeason = async (): Promise<TeamSeason> =>
	(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		g.get("userTid"),
		g.get("season"),
	]))!;

describe("announcing the goals", () => {
	beforeEach(async () => {
		const row = await teamSeason();
		delete row.ownerObjectives;
		delete row.ownerPlanTerm;
		await idb.cache.teamSeasons.put(row);
		await idb.cache.messages.clear();
		await installOwner(makeOwner(OWNER_EID, g.get("userTid")));
	});

	test("the owner writes a letter listing this season's goals", async () => {
		const row = await teamSeason();
		row.ownerObjectives = [{ kind: "wins", target: 9 }];
		row.ownerPlanTerm = rebuild(g.get("season"), g.get("season") + 1);
		await idb.cache.teamSeasons.put(row);
		await announceGoals();

		const messages = await idb.cache.messages.getAll();
		assert.lengthOf(messages, 1);
		const [message] = messages;
		assert.strictEqual(message!.from, `Test Owner${OWNER_EID}`);
		assert.strictEqual(message!.subject, "Goals for the season");
		assert.strictEqual(message!.tid, g.get("userTid"));
		assert.include(message!.text, "9 games");
		assert.include(message!.text, `rebuild through ${g.get("season") + 1}`);
	});

	test("no goals means no letter", async () => {
		await announceGoals();
		assert.lengthOf(await idb.cache.messages.getAll(), 0);
	});
});
