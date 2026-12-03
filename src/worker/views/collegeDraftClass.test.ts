import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PHASE } from "../../common/constants.ts";
import { ROLE_TIERS, DEFAULT_LEVEL } from "@fne/football";
import type { Player } from "../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import { setScoutingLevels } from "../../test/setScoutingLevels.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
} from "../core/college/io/db.ts";
import { eligibleEarly, leavesNow } from "@fne/college";
import { editCollegePlayer } from "../core/college/io/edits.ts";
import { draftBoard } from "../core/college/io/projection.ts";
import { revealThrough } from "../core/college/runtime/reveal.ts";
import { buildWorld } from "../core/college/runtime/world.ts";
import college from "../core/college/index.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import develop from "../core/player/develop.ts";
import collegeDraftClass, {
	BOARD_SIZE,
	draftPreview,
	rolesOf,
	type DraftClassBoard,
} from "./collegeDraftClass.ts";
import playerGenerate from "../core/player/generate.ts";
import { getUserEstimate } from "../core/scouting/estimate/levels.ts";
import teamGenerate from "../core/team/generate.ts";

const LID = 7853;
const SEASON = 2027;
const LEAGUE_SEED = 431;
const SEEDS = PROGRAMS.slice(0, 8);
const WEEKS = 3;
const USER_TID = 0;
const WATCH_COLOR = 1;
const TIMEOUT = 300_000;
const ROUNDS = /^(Round \d(–\d)?|Undrafted)$/;
const TIERS: readonly string[] = ROLE_TIERS;
const PRO_PLAYERS = 60;
const PRO_TID = 1;
const PRO_AGE = 26;
const PREVIEW = 8;

const proPlayers = () => {
	const rows = [];
	for (let i = 0; i < PRO_PLAYERS; i++) {
		const p = playerGenerate(PRO_TID, PRO_AGE, SEASON - 4, true);
		develop(p, 0);
		rows.push({ ...p, pid: i });
	}
	return rows;
};

let all: Player[];

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const load = async () => {
	const args = {
		updateEvents: new Set(["firstRun"]),
	} as unknown as Parameters<typeof collegeDraftClass.load>[0];
	return (await collegeDraftClass.load(args))!;
};

const board = async () => {
	const data = await load();
	assert.isTrue(data.enabled && !data.building);
	return data as DraftClassBoard;
};

beforeAll(async () => {
	await openFakeLeague(LID);
	await resetCache({});
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("collegeLeague", true);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	await revealThrough(SEASON, WEEKS);
	await commitPending();
	all = await players();
}, TIMEOUT);

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	g.setWithoutSavingToDB("lid", LID);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("userTid", USER_TID);
	await resetCache({ teams: helpers.getTeamsDefault().map(teamGenerate) });
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
});

test("the board holds every player in his last season and every underclassman not expected to return, in public order", async () => {
	const { entries } = await draftBoard();
	const expected = entries
		.filter((entry) => entry.standing !== "return")
		.slice(0, BOARD_SIZE)
		.map((entry) => entry.p.pid);
	const { rows, draftYear } = await board();

	assert.strictEqual(draftYear, SEASON);
	assert.deepStrictEqual(
		rows.map((row) => row.pid),
		expected,
	);
	assert.deepStrictEqual(
		rows.map((row) => row.rank),
		rows.map((_, index) => index + 1),
	);
	const seniors = all.filter((p) => leavesNow(p, SEASON)).length;
	assert.isAbove(seniors, 0);
});

test("no player too young to leave is on the board", async () => {
	const { rows } = await board();
	const may = new Set(
		all
			.filter((p) => leavesNow(p, SEASON) || eligibleEarly(p, SEASON))
			.map((p) => p.pid),
	);
	assert.isNotEmpty(rows);
	assert.isTrue(rows.every((row) => may.has(row.pid)));
});

test("roles come from the scouts' estimate against the starter at the position, and an unseen potential names none", () => {
	const STARTER = 62;
	const estimate = {
		ovr: 60,
		ovrRange: [55, 65] as [number, number],
		pot: 82,
		potRange: [76, 88] as [number, number],
		potVisible: true,
	};

	assert.deepStrictEqual(rolesOf(estimate, STARTER), {
		role: { likely: "solid", best: "solid", worst: "marginal" },
		potentialRole: { likely: "elite", best: "elite", worst: "elite" },
	});
	assert.isUndefined(
		rolesOf({ ...estimate, potVisible: false }, STARTER).potentialRole,
	);
	assert.deepStrictEqual(rolesOf(estimate, undefined), {
		role: undefined,
		potentialRole: undefined,
	});
});

test("a row reads ability as roles and carries no rating, estimate or range", async () => {
	const { rows } = await board();
	for (const row of rows) {
		for (const key of ["ovr", "pot", "ovrRange", "potRange"]) {
			assert.notProperty(row, key);
		}
	}
});

test("the potential role is named only for a prospect whose potential the scouts have seen, from the same tiers", async () => {
	await resetCache({
		teams: helpers.getTeamsDefault().map(teamGenerate),
		players: proPlayers(),
	});
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
	const { rows } = await board();
	const seen = new Set(
		all
			.filter((p) => {
				const prospect = college.asProspect(p);
				return getUserEstimate(prospect, prospect.ratings.at(-1)!).potVisible;
			})
			.map((p) => p.pid),
	);
	for (const row of rows) {
		assert.strictEqual(row.potentialRole !== undefined, seen.has(row.pid));
		if (row.potentialRole) {
			assert.include(TIERS, row.potentialRole.likely);
			assert.include(TIERS, row.potentialRole.best);
			assert.include(TIERS, row.potentialRole.worst);
		}
	}
});

test("a row names the role he would fill on a pro team today, against the starters the league has at his position", async () => {
	await resetCache({
		teams: helpers.getTeamsDefault().map(teamGenerate),
		players: proPlayers(),
	});
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
	const { rows } = await board();
	const roles = rows.flatMap((row) => (row.role ? [row.role] : []));

	assert.isNotEmpty(roles);
	for (const role of roles) {
		assert.include(TIERS, role.best);
		assert.isAtMost(TIERS.indexOf(role.best), TIERS.indexOf(role.worst));
	}
});

test("without a pro starter at his position a row names no role", async () => {
	const { rows } = await board();
	assert.isTrue(rows.every((row) => row.role === undefined));
});

test("the preview is the top of the board of the season in play, and nothing for another season", async () => {
	const { rows } = await board();
	const preview = await draftPreview(SEASON, PREVIEW);

	assert.strictEqual(preview?.draftYear, SEASON);
	assert.deepStrictEqual(preview?.rows, rows.slice(0, PREVIEW));
	assert.isUndefined(await draftPreview(SEASON - 1, PREVIEW));
});

test("the projection is a round of the draft, earlier for a better place on the board", async () => {
	const { rows } = await board();
	assert.isTrue(rows.every((row) => ROUNDS.test(row.round)));
	assert.strictEqual(rows[0]!.round, "Round 1");
});

test("a row says who he is, where he plays and whether he is watched", async () => {
	const first = (await board()).rows[0]!;
	await editCollegePlayer(first.pid, { watch: WATCH_COLOR });
	const row = (await board()).rows[0]!;
	const p = all.find((x) => x.pid === first.pid)!;
	const program = SEEDS[p.collegeCareer!.ctid]!;

	assert.strictEqual(row.name, `${p.firstName} ${p.lastName}`);
	assert.strictEqual(row.program.abbrev, program.abbrev);
	assert.strictEqual(row.age, SEASON - p.born.year);
	assert.strictEqual(row.watch, WATCH_COLOR);
	await editCollegePlayer(first.pid, { watch: 0 });
});

test("the filters offer the positions and the conferences on the board", async () => {
	const { rows, positions, conferences } = await board();
	assert.sameMembers(positions, [...new Set(rows.map((row) => row.pos))]);
	assert.sameMembers(conferences, [
		...new Set(rows.map((row) => row.program.conference)),
	]);
});

test("with the setting off there is no board", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.deepStrictEqual(await load(), { enabled: false });
});
