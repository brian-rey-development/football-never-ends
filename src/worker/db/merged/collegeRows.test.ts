import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { isCollegePlayer } from "../../../common/isCollegePlayer.ts";
import type { Player, PlayerWithoutKey } from "../../../common/types/player.ts";
import {
	makeCollegeRow,
	withDraftYear,
	storeCollegeRows,
} from "../../../test/collegeFixtures.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { idb } from "../idb.ts";
import { getPlayersActiveSeason, type PlayersSelector } from "./players.ts";
import generate from "../../core/player/generate.ts";

const LID = 7805;
const SEASON = 2016;
const PRO_PID = 1;
const PRO_DRAFT_YEAR = SEASON - 5;
const STALE_DRAFT_YEAR = SEASON - 2;

let collegePids: number[] = [];

const retiredPro = (): Player => ({
	...generate(PLAYER.RETIRED, 30, PRO_DRAFT_YEAR, true),
	pid: PRO_PID,
	retiredYear: SEASON - 1,
	hof: 1,
	note: "pro",
	noteBool: 1,
	watch: 1,
});

const collegeRowDraftedIn = (
	year: number,
	overrides: Partial<PlayerWithoutKey> = {},
) => withDraftYear(makeCollegeRow(SEASON, overrides), year);

const collegeRows = () => [
	collegeRowDraftedIn(SEASON + 2),
	collegeRowDraftedIn(SEASON),
	collegeRowDraftedIn(STALE_DRAFT_YEAR, { note: "x", noteBool: 1, watch: 1 }),
];

const pidsOf = (players: Player[]) => players.map((p) => p.pid);

beforeAll(() => openFakeLeague(LID));
afterAll(closeFakeLeague);

beforeEach(async () => {
	await idb.league.clear("players");
	await resetCache({});
	await idb.league.put("players", retiredPro());
	collegePids = await storeCollegeRows(collegeRows());
});

const SELECTORS: [string, PlayersSelector | undefined][] = [
	["the whole store", undefined],
	["draftYear of the senior", { draftYear: SEASON }],
	["draftYear of the stale row", { draftYear: STALE_DRAFT_YEAR }],
	["retired", { retired: true, minDraftYear: SEASON - 10 }],
	["activeAndRetired", { activeAndRetired: true }],
	["activeSeason", { activeSeason: SEASON }],
	["activeSeason of last year", { activeSeason: SEASON - 1 }],
	["retiredYear", { retiredYear: Infinity }],
	["note", { note: true }],
	["watch", { watch: true }],
	["hof", { hof: true }],
];

const PRO_SELECTORS: PlayersSelector[] = [
	{ note: true },
	{ watch: true },
	{ hof: true },
];

test.each(SELECTORS)("%s returns no college row", async (_name, selector) => {
	const rows = await idb.merged.players.getAll(selector);
	assert.deepStrictEqual(pidsOf(rows.filter(isCollegePlayer)), []);
});

test("asking for college pids returns only the pro rows asked for", async () => {
	const rows = await idb.merged.players.getAll({
		pids: [PRO_PID, ...collegePids],
	});
	assert.deepStrictEqual(pidsOf(rows), [PRO_PID]);
});

test("the pro rows are still returned", async () => {
	for (const selector of PRO_SELECTORS) {
		const rows = await idb.merged.players.getAll(selector);
		assert.deepStrictEqual(pidsOf(rows), [PRO_PID]);
	}
});

test("get by pid does not return a college row", async () => {
	for (const pid of collegePids) {
		assert.isUndefined(await idb.merged.players.get(pid));
	}
	assert.strictEqual((await idb.merged.players.get(PRO_PID))?.pid, PRO_PID);
});

test("forEach skips college rows", async () => {
	const seen: number[] = [];
	await idb.merged.players.forEach(undefined, (p) => {
		seen.push(p.pid);
	});
	assert.deepStrictEqual(seen, [PRO_PID]);
});

test("the read for another league's active players skips college rows", async () => {
	const rows = await getPlayersActiveSeason(idb.league, SEASON - 1);
	assert.deepStrictEqual(pidsOf(rows.filter(isCollegePlayer)), []);
	assert.deepStrictEqual(pidsOf(rows), [PRO_PID]);
});
