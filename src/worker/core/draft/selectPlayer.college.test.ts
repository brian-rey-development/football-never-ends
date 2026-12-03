import { assert, beforeEach, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Player } from "../../../common/types/player.ts";
import { makeCollegeRow } from "../../../test/collegeFixtures.ts";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { ratingsAtDraft } from "../player/ratingsAtDraft.ts";
import { selectPlayer } from "./selectPlayer.ts";
import generate from "../team/generate.ts";

const SEASON = 2030;
const COLLEGE_SEASONS = 3;
const FRESHMAN_OVR = 31;
const GAIN_PER_SEASON = 12;
const SENIOR_OVR = FRESHMAN_OVR + GAIN_PER_SEASON * (COLLEGE_SEASONS - 1);

// A prospect from college, with a ratings row for each of his college seasons
const collegeProspect = (): Player => {
	const row = makeCollegeRow(SEASON - COLLEGE_SEASONS + 1);
	const base = row.ratings.at(-1)!;
	const ratings = Array.from({ length: COLLEGE_SEASONS }, (_, year) => ({
		...base,
		season: SEASON - COLLEGE_SEASONS + 1 + year,
		ovr: FRESHMAN_OVR + GAIN_PER_SEASON * year,
		pot: SENIOR_OVR + 10 - year,
	}));
	return {
		...row,
		tid: PLAYER.UNDRAFTED,
		ratings,
		draft: { ...row.draft, year: SEASON },
	} as Player;
};

const pick: DraftPick = {
	dpid: 1,
	round: 1,
	pick: 1,
	tid: 0,
	originalTid: 0,
	season: SEASON,
};

beforeEach(async () => {
	resetG();
	await resetCache({ teams: helpers.getTeamsDefault().map(generate) });
	idb.league = mockIDBLeague();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.DRAFT);
});

test("a generated prospect is rated at his draft by his only row", () => {
	const { collegeCareer: _career, ...generated } = collegeProspect();
	const p = { ...generated, ratings: generated.ratings.slice(0, 1) } as Player;
	assert.strictEqual(ratingsAtDraft(p).ovr, FRESHMAN_OVR);
});

test("a prospect from college is rated at his draft by his last college season", () => {
	const row = ratingsAtDraft(collegeProspect());
	assert.strictEqual(row.ovr, SENIOR_OVR);
	assert.strictEqual(row.season, SEASON);
});

test("years after his draft he is still rated at it by that season", () => {
	const p = collegeProspect();
	p.ratings.push({ ...p.ratings.at(-1)!, season: SEASON + 1, ovr: 90 });
	assert.strictEqual(ratingsAtDraft(p).ovr, SENIOR_OVR);
});

test("a drafted college player's draft record holds what he was at the draft, not as a freshman", async () => {
	const pid = await idb.cache.players.add(collegeProspect());
	await idb.cache.draftPicks.put(pick);

	assert.isTrue(await selectPlayer(pick, pid));
	const p = (await idb.cache.players.get(pid))!;
	assert.strictEqual(p.draft.ovr, SENIOR_OVR);
	assert.strictEqual(p.draft.pot, p.ratings.at(-1)!.pot);
	assert.strictEqual(p.draft.round, 1);
});
