import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { COLLEGE_PID_BASE, PHASE, PLAYER } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player, TeamScouting } from "../../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { makeScoutingReport, resetCache } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { leaveClassesToCollege } from "./collegeClasses.ts";
import develop from "../player/develop.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";

const LID = 7843;
const SEASON = 2031;
const USER_TID = 0;
const OTHER_TID = 1;
const PRO_TEAMS = 4;
const PROSPECT_AGE = 21;
const PER_CLASS = 5;
const TIMEOUT = 60_000;
const NOTICE = /^The college league now supplies the draft classes, so (\d+) /;

const leagueAt = (phase: Phase, collegeLeague = true) => {
	g.setWithoutSavingToDB("collegeLeague", collegeLeague);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", phase);
};

const addOne = (year: number, change: Partial<Player> = {}) => {
	const p = playerGenerate(PLAYER.UNDRAFTED, PROSPECT_AGE, year, false);
	develop(p, 0);
	return idb.cache.players.add({ ...p, ...change });
};

const addProspects = async (count: number, year: number) => {
	for (let i = 0; i < count; i++) {
		await addOne(year);
	}
};

const classSizes = async () => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	const sizes = new Map<number, number>();
	for (const p of prospects) {
		sizes.set(p.draft.year, (sizes.get(p.draft.year) ?? 0) + 1);
	}
	return Object.fromEntries(sizes);
};

const stays = async (pid: number) =>
	(await idb.cache.players.get(pid)) !== undefined;

const setPending = async (pid: number, tid = USER_TID) => {
	const t = (await idb.cache.teams.get(tid))!;
	const scouting: TeamScouting = {
		week: 0,
		used: 1,
		daysIntoWeek: 0,
		pending: [
			{ pid, tid, season: SEASON, phase: PHASE.REGULAR_SEASON, week: 0 },
		],
	};
	await idb.cache.teams.put({ ...t, scouting });
};

const notices = async () =>
	(await idb.cache.events.getAll()).filter((event) =>
		NOTICE.test(event.text ?? ""),
	);

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
});

afterAll(closeFakeLeague);

beforeEach(async () => {
	await resetCache({
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	g.setWithoutSavingToDB("numActiveTeams", PRO_TEAMS);
	g.setWithoutSavingToDB("userTid", USER_TID);
	g.setWithoutSavingToDB("userTids", [USER_TID]);
});

test(
	"with the setting on in the regular season the generated prospects of all three years are removed",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		for (const year of [SEASON, SEASON + 1, SEASON + 2]) {
			await addProspects(PER_CLASS, year);
		}
		assert.strictEqual(await leaveClassesToCollege(), PER_CLASS * 3);
		assert.deepStrictEqual(await classSizes(), {});
	},
	TIMEOUT,
);

test(
	"a prospect the user watched, noted or scouted stays in his class",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		const watched = await addOne(SEASON, { watch: 1 });
		const noted = await addOne(SEASON + 1, { note: "Fast.", noteBool: 1 });
		const reported = await addOne(SEASON + 2, {
			scoutingReports: [makeScoutingReport(USER_TID, 1)],
		});
		const requested = await addOne(SEASON);
		await setPending(requested);
		const untouched = await addOne(SEASON);
		assert.strictEqual(await leaveClassesToCollege(), 1);
		for (const pid of [watched, noted, reported, requested]) {
			assert.isTrue(await stays(pid));
		}
		assert.isFalse(await stays(untouched));
	},
	TIMEOUT,
);

test(
	"a report or a request of another team does not keep a prospect",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		const reported = await addOne(SEASON, {
			scoutingReports: [makeScoutingReport(OTHER_TID, 1)],
		});
		const requested = await addOne(SEASON);
		await setPending(requested, OTHER_TID);
		assert.strictEqual(await leaveClassesToCollege(), 2);
		assert.isFalse(await stays(reported));
		assert.isFalse(await stays(requested));
	},
	TIMEOUT,
);

test(
	"with the setting off nothing is removed",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON, false);
		await addProspects(PER_CLASS, SEASON);
		assert.strictEqual(await leaveClassesToCollege(), 0);
		assert.deepStrictEqual(await classSizes(), { [SEASON]: PER_CLASS });
		assert.lengthOf(await notices(), 0);
	},
	TIMEOUT,
);

test(
	"after the playoffs the current class is left alone and the later ones are cleared",
	async () => {
		leagueAt(PHASE.DRAFT);
		for (const year of [SEASON, SEASON + 1, SEASON + 2]) {
			await addProspects(PER_CLASS, year);
		}
		assert.strictEqual(await leaveClassesToCollege(), PER_CLASS * 2);
		assert.deepStrictEqual(await classSizes(), { [SEASON]: PER_CLASS });
	},
	TIMEOUT,
);

test(
	"a prospect that came from college is never removed",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		await addProspects(PER_CLASS, SEASON);
		const fromCollege = await addOne(SEASON, { pid: COLLEGE_PID_BASE });
		assert.strictEqual(await leaveClassesToCollege(), PER_CLASS);
		assert.isTrue(await stays(fromCollege));
	},
	TIMEOUT,
);

test(
	"the removal is logged once with its count",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		await addProspects(PER_CLASS, SEASON);
		await leaveClassesToCollege();
		const found = await notices();
		assert.lengthOf(found, 1);
		assert.strictEqual(
			found[0]!.text,
			`The college league now supplies the draft classes, so ${PER_CLASS} generated prospects were removed. The ones you watched, noted or scouted stay.`,
		);
	},
	TIMEOUT,
);

test(
	"nothing is logged when nothing was removed",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		await addOne(SEASON, { watch: 1 });
		assert.strictEqual(await leaveClassesToCollege(), 0);
		assert.lengthOf(await notices(), 0);
	},
	TIMEOUT,
);

test(
	"a real player and a prospect with a picture of his own were not generated, so they stay",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		const real = await addOne(SEASON, { real: true });
		const pictured = await addOne(SEASON + 1, { imgURL: "/img/custom.png" });
		await addProspects(PER_CLASS, SEASON);
		assert.strictEqual(await leaveClassesToCollege(), PER_CLASS);
		assert.isTrue(await stays(real));
		assert.isTrue(await stays(pictured));
	},
	TIMEOUT,
);
