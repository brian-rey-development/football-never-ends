import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { PROGRAMS } from "../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	stageRecord,
} from "../../core/college/io/db.ts";
import { editCollegePlayer } from "../../core/college/io/edits.ts";
import { runOffseason } from "../../core/college/runtime/offseason.ts";
import { createPrograms } from "../../core/college/ports/programs.ts";
import { withSeededStream } from "@fne/college";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { updateOfficeDesk } from "./desk.ts";

const LID = 7861;
const TEAMS = 4;
const SEASON = 2026;
const LEAGUE_SEED = 5183;
const WATCHED = 2;
const FIRST_RUN = { updateEvents: new Set(["firstRun"]) };

let rows: Player[];

const loadDesk = async () => {
	const args = FIRST_RUN as unknown as Parameters<typeof updateOfficeDesk>[0];
	return (await updateOfficeDesk(args))!.officeDesk;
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
	rows = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	await editCollegePlayer(rows[0]!.pid, { watch: 1 });
	await editCollegePlayer(rows[1]!.pid, { watch: WATCHED });
	await editCollegePlayer(rows[2]!.pid, { note: "Second look" });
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

test("the Watching tile counts the watched players still in college", async () => {
	assert.strictEqual((await loadDesk()).watching, WATCHED);
});

test("a player who has only a note is not counted as watched", async () => {
	assert.strictEqual((await loadDesk()).notes, 1);
	assert.strictEqual((await loadDesk()).watching, WATCHED);
});

test("with the setting off the tile counts no college player", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.strictEqual((await loadDesk()).watching, 0);
});
