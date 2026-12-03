import { afterEach, assert, beforeEach, test, vi } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { mockIDBLeague, resetG } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { loadLeagueEvidence } from "../gm/evidence/league.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import {
	KIT_SEASON,
	makeKitGm,
	markAt,
	setupKit,
} from "../testing/evidenceKit.ts";
import { advanceDay, windowStart } from "./advanceDay.ts";
import { setWatch, watchState } from "./watch.ts";
import { resetExecutiveState } from "./resetExecutiveState.ts";

const LID = 1;
const LATEST_EVENT_ID = 5;

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("lid", LID);
	g.setWithoutSavingToDB("season", KIT_SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
});

afterEach(() => {
	vi.restoreAllMocks();
	resetExecutiveState();
	resetG();
	idb.league = undefined as never;
});

test("drops the memoized staff context", () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	const first = loadStaffContext();
	assert.strictEqual(loadStaffContext(), first);
	resetExecutiveState();
	assert.notStrictEqual(loadStaffContext(), first);
});

test("forgets what the follow-up watch had learned", () => {
	g.setWithoutSavingToDB("lid", 1);
	setWatch(true);
	assert.strictEqual(watchState(), true);
	resetExecutiveState();
	assert.isUndefined(watchState());
});

test("forgets the day cursor of the open league", async () => {
	idb.league = mockIDBLeague();
	vi.spyOn(idb.cache, "nextId").mockResolvedValue(LATEST_EVENT_ID);
	setWatch(false);
	await advanceDay();
	await advanceDay();
	assert.strictEqual(windowStart(LID, KIT_SEASON), LATEST_EVENT_ID);
	resetExecutiveState();
	assert.isUndefined(windowStart(LID, KIT_SEASON));
});

test("drops the memoized league evidence", async () => {
	idb.league = mockIDBLeague();
	await setupKit([], []);
	await idb.cache.executives.add(
		makeKitGm(1, [{ tid: 1, start: markAt(KIT_SEASON, PHASE.PRESEASON) }]),
	);
	const first = await loadLeagueEvidence();
	assert.strictEqual(await loadLeagueEvidence(), first);
	resetExecutiveState();
	assert.notStrictEqual(await loadLeagueEvidence(), first);
});
