import { afterAll, afterEach, assert, beforeAll, test, vi } from "vitest";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import * as teamPerception from "../../player/teamPerception.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../io/db.ts";
import { draftCandidates } from "@fne/college";
import { loadSeasonInput, type SeasonInput } from "./season.ts";
import { WARM_BATCH, warmDraftEstimates } from "./warmDraft.ts";
import { buildWorld } from "./world.ts";

const LID = 7861;
const SEASON = 2026;
const LEAGUE_SEED = 851;
const SEEDS = PROGRAMS.slice(0, 12);
const TIMEOUT = 120_000;

let input: SeasonInput;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("season", SEASON);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	input = await loadSeasonInput(SEASON);
}, TIMEOUT);

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

afterEach(() => {
	vi.restoreAllMocks();
});

test("the estimate of every player who could leave is made, and of nobody else", async () => {
	const estimate = vi.spyOn(teamPerception, "getConsensusEstimate");
	await warmDraftEstimates(input.players, SEASON);
	const wanted = draftCandidates(input.players, SEASON);
	assert.isAbove(wanted.length, 0);
	assert.isBelow(wanted.length, input.players.length);
	assert.sameMembers(
		estimate.mock.calls.map(([p]) => p.pid),
		wanted.map((p) => p.pid),
	);
});

test("a discard stops it after the batch it was in", async () => {
	const wanted = draftCandidates(input.players, SEASON);
	assert.isAbove(wanted.length, WARM_BATCH);
	const estimate = vi.spyOn(teamPerception, "getConsensusEstimate");
	const warming = warmDraftEstimates(input.players, SEASON);
	discardPending();
	await warming;
	assert.lengthOf(estimate.mock.calls, WARM_BATCH);
});
