import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	stageRecord,
} from "../core/college/io/db.ts";
import { editCollegePlayer } from "../core/college/io/edits.ts";
import { runOffseason } from "../core/college/runtime/offseason.ts";
import { createPrograms } from "../core/college/ports/programs.ts";
import { withSeededStream } from "@fne/college";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import { NOT_EVALUATED } from "./footballWatch.ts";
import notes from "./notes.ts";
import { countNotes, officeNotes } from "./office/notes.ts";
import watchList from "./watchList.ts";

const LID = 7850;
const TEAMS = 4;
const SEASON = 2026;
const LEAGUE_SEED = 5179;
const WATCH_COLOR = 2;
const ELIGIBLE_AFTER = 3;
const FIRST_RUN = { updateEvents: new Set(["firstRun"]) };

let watched: Player;
let noted: Player;

const collegePlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const loadWatchList = async () => {
	const args = {
		...FIRST_RUN,
		inputs: { playoffs: "regularSeason", statType: "totals" },
	} as unknown as Parameters<typeof watchList.load>[0];
	return (await watchList.load(args))!;
};

const loadNotes = async () => {
	const args = {
		...FIRST_RUN,
		inputs: { type: "player" },
	} as unknown as Parameters<typeof notes.load>[0];
	return (await notes.load(args))!;
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("season", SEASON);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, SEASON, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await runOffseason(SEASON);
	await commitPending();
	[watched, noted] = (await collegePlayers()) as [Player, Player];
	await editCollegePlayer(watched.pid, { watch: WATCH_COLOR });
	await editCollegePlayer(noted.pid, { note: "Second look" });
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await resetCache({});
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("season", SEASON + 1);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
});

const collegeRows = async () =>
	((await loadWatchList()).footballWatch ?? []).filter(
		(row) => row.status === "college",
	);

test("the watch list holds a watched college player as a type of his own, with his program and class", async () => {
	const rows = await collegeRows();
	const program = PROGRAMS[watched.collegeCareer!.ctid]!;
	assert.lengthOf(rows, 1);
	const row = rows[0]!;
	assert.deepStrictEqual(
		{
			pid: row.pid,
			name: row.name,
			pos: row.pos,
			age: row.age,
			tid: row.tid,
			list: row.list,
			college: row.college,
		},
		{
			pid: watched.pid,
			name: `${watched.firstName} ${watched.lastName}`,
			pos: watched.ratings.at(-1)!.pos,
			age: SEASON + 1 - watched.born.year,
			tid: PLAYER.COLLEGE,
			list: WATCH_COLOR,
			college: {
				abbrev: program.abbrev,
				name: program.name,
				classLabel: "Freshman",
				eligible: false,
			},
		},
	);
});

test("a watched college player too young for the draft shows no ability and no potential", async () => {
	const row = (await collegeRows())[0]!;
	assert.deepStrictEqual(row.ovr, NOT_EVALUATED);
	assert.isUndefined(row.pot);
});

test("a watched college player a pro team may scout shows the user's range of his ability", async () => {
	g.setWithoutSavingToDB("season", SEASON + ELIGIBLE_AFTER);
	const row = (await collegeRows())[0]!;
	assert.isTrue(row.college!.eligible);
	assert.notDeepEqual(row.ovr, NOT_EVALUATED);
	assert.isBelow(row.ovr.lo, row.ovr.hi);
});

test("a player noted and not watched is not on the watch list", async () => {
	const pids = (await collegeRows()).map((row) => row.pid);
	assert.notInclude(pids, noted.pid);
});

test("the notes page holds the noted college players with the note", async () => {
	const data = await loadNotes();
	assert.strictEqual(data.type, "player");
	const rows = ("collegePlayers" in data && data.collegePlayers) || [];
	assert.deepStrictEqual(
		rows.map((row) => [row.pid, row.note, row.watch]),
		[[noted.pid, "Second look", 0]],
	);
});

test("the office reads back a note on a college player, saying where he plays", async () => {
	const program = PROGRAMS[noted.collegeCareer!.ctid]!;
	const pos = noted.ratings.at(-1)!.pos;
	assert.deepInclude(await officeNotes(), {
		key: `player-${noted.pid}`,
		kind: "player",
		title: `${noted.firstName} ${noted.lastName}`,
		sub: `${pos}, ${program.abbrev}, Freshman`,
		note: "Second look",
		link: ["college_player", noted.pid],
	});
	assert.strictEqual(await countNotes(), 1);
});

test("with the setting off the office holds no note on a college player", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.deepStrictEqual(await officeNotes(), []);
	assert.strictEqual(await countNotes(), 0);
});

test("with the setting off neither list holds a college player", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.deepStrictEqual(await collegeRows(), []);
	const data = await loadNotes();
	assert.deepStrictEqual(
		"collegePlayers" in data ? data.collegePlayers : undefined,
		[],
	);
});
