import { isGm } from "../kernel/roles.ts";
import "fake-indexeddb/auto";
import { foundingMark } from "./founding.ts";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
	vi,
} from "vitest";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import {
	LEAGUE_DATABASE_VERSION,
	PHASE,
} from "../../../../common/constants.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { last } from "@fne/kernel";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import local from "../../../util/local.ts";
import { getDefaultSettings } from "../../../views/newLeague.ts";
import "../../../index.ts";
import { ensureExecutives } from "./ensureExecutives.ts";
import { updateExecutive } from "../kernel/store.ts";
import { nextEid } from "../kernel/eids.ts";
import { initDefaults } from "../../../util/loadNames.ts";
import api from "../../../api/index.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { createStream } from "../../league/createStream/index.ts";
import loadGameAttributes from "../../league/loadGameAttributes.ts";
import name from "../../player/name.ts";
import addNewTeamToExistingLeague from "../../team/addNewTeamToExistingLeague.ts";
import disable from "../../team/disable.ts";
import switchTo from "../../team/switchTo.ts";

const STARTING_SEASON = 2016;
const USER_TID = 0;
const OTHER_TID = 1;
const NUM_TEAMS = 32;
const FIRST_EID = 1;
const SEED = 424242;

const createLeague = async () => {
	await createStream(
		{},
		{
			confs: last(defaultGameAttributes.confs).value,
			divs: last(defaultGameAttributes.divs).value,
			fromFile: {
				gameAttributes: undefined,
				hasRookieContracts: true,
				maxGid: undefined,
				startingSeason: undefined,
				teams: undefined,
				version: LEAGUE_DATABASE_VERSION,
			},
			keptKeys: new Set(),
			lid: 0,
			name: "Executives",
			setLeagueCreationStatus: () => {},
			settings: getDefaultSettings(),
			shuffleRosters: false,
			startingSeasonFromInput: String(STARTING_SEASON),
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: USER_TID,
		},
	);
	await loadGameAttributes();
};

// Owners and coaches share the sequence, so a new GM's eid follows theirs too, while coordinators number apart
const lastEid = async () => nextEid(await idb.cache.executives.getAll()) - 1;

const allExecutives = async () =>
	(await idb.cache.executives.getAll())
		.filter(isGm)
		.toSorted((a, b) => a.eid - b.eid);

const wipe = () => idb.cache.executives.clear();

const openTids = (gms: Executive[]) =>
	gms
		.flatMap((gm) => gm.tenures.filter((t) => t.end === undefined))
		.map((t) => t.tid)
		.toSorted((a, b) => a - b);

const now = async () => ({
	season: g.get("season"),
	phase: g.get("phase"),
	eventEid: await idb.cache.nextId("events"),
});

const setUserTids = (userTids: number[]) => {
	g.setWithoutSavingToDB("userTids", userTids);
	g.setWithoutSavingToDB("userTid", userTids[0]!);
};

const setDisabled = async (tid: number, disabled: boolean) => {
	const t = (await idb.cache.teams.get(tid))!;
	await idb.cache.teams.put({ ...t, disabled });
};

const setPhase = (phase: Phase) => g.setWithoutSavingToDB("phase", phase);

beforeAll(async () => {
	// Test files in a project share a worker, so earlier ones can leave a mocked idb.league or a closed idb.meta behind
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createLeague();
	basePhase = g.get("phase");
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

let basePhase: Phase;

beforeEach(async () => {
	setPhase(basePhase);
	setUserTids([USER_TID]);
	g.setWithoutSavingToDB("spectator", false);
	g.setWithoutSavingToDB("gender", "male");
	g.setWithoutSavingToDB("scoutingSeed", SEED);
	await setDisabled(OTHER_TID, false);
	await wipe();
	await ensureExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("a new league", () => {
	test("has one GM per AI team, each running it from this season's preseason", async () => {
		const gms = await allExecutives();
		assert.strictEqual(gms.length, NUM_TEAMS - 1);
		assert.deepStrictEqual(
			openTids(gms),
			Array.from({ length: NUM_TEAMS - 1 }, (_, i) => i + 1),
		);
		assert.deepStrictEqual(
			gms.map((gm) => gm.eid),
			Array.from({ length: NUM_TEAMS - 1 }, (_, i) => FIRST_EID + i),
		);
		const mark = foundingMark(await now());
		for (const gm of gms) {
			assert.deepStrictEqual(gm.tenures[0]!.start, mark);
		}
	});

	test(
		"creating the league already hired them, with no explicit call",
		async () => {
			await wipe();
			await createLeague();
			assert.strictEqual((await allExecutives()).length, NUM_TEAMS - 1);
		},
		LEAGUE_SETUP_TIMEOUT_MS,
	);
});

describe("ensureExecutives", () => {
	test("ensureExecutives is idempotent and seeded", async () => {
		const first = await allExecutives();
		const add = vi.spyOn(idb.cache.executives, "add");
		const addAll = vi.spyOn(idb.cache.executives, "addAll");
		const put = vi.spyOn(idb.cache.executives, "put");
		const putAll = vi.spyOn(idb.cache.executives, "putAll");

		await ensureExecutives();
		for (const spy of [add, addAll, put, putAll]) {
			assert.strictEqual(spy.mock.calls.length, 0);
		}
		assert.deepStrictEqual(await allExecutives(), first);

		await wipe();
		await ensureExecutives();
		assert.deepStrictEqual(await allExecutives(), first);

		g.setWithoutSavingToDB("scoutingSeed", SEED + 1);
		await wipe();
		await ensureExecutives();
		assert.notDeepEqual(await allExecutives(), first);
	});

	test("generation does not shift the simulation random stream", async () => {
		await wipe();
		const spy = vi.spyOn(Math, "random");
		await ensureExecutives();
		assert.strictEqual(spy.mock.calls.length, 0);
		assert.strictEqual((await allExecutives()).length, NUM_TEAMS - 1);
	});

	test("a team with no GM gets one at the next free eid", async () => {
		const before = await allExecutives();
		const removed = before.find((gm) => gm.tenures[0]!.tid === 7)!;
		await idb.cache.executives.delete(removed.eid);
		const last = await lastEid();

		await ensureExecutives();
		const after = await allExecutives();
		const hired = after.find((gm) => gm.tenures[0]!.tid === 7)!;
		assert.strictEqual(hired.eid, last + 1);
		assert.strictEqual(after.length, before.length);
		assert.isUndefined(hired.tenures[0]!.end);
	});

	test("two leagues with the same scoutingSeed hire the same GMs", async () => {
		const first = await allExecutives();
		await wipe();
		g.setWithoutSavingToDB("scoutingSeed", SEED);
		await ensureExecutives();
		assert.deepStrictEqual(await allExecutives(), first);
	});
});

describe("bio load order", () => {
	test("player generation after ensureExecutives uses the league gender's names", async () => {
		const generated = async (gender: "female" | "male") => {
			g.setWithoutSavingToDB("gender", gender);
			local.playerBioInfo = undefined;
			await wipe();
			await ensureExecutives();
			return (await name("Argentina")).firstName;
		};
		assert.strictEqual(await generated("male"), "FirstName");
		assert.notStrictEqual(await generated("female"), "FirstName");
		assert.strictEqual(await generated("male"), "FirstName");
	});

	test("a female league leaves the name cache on the female names", async () => {
		g.setWithoutSavingToDB("gender", "female");
		local.playerBioInfo = undefined;
		await wipe();
		await ensureExecutives();
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		await name("Argentina");
		assert.strictEqual(fetchSpy.mock.calls.length, 0);
		g.setWithoutSavingToDB("gender", "male");
	});

	test("a female league hires women from the female pool", async () => {
		g.setWithoutSavingToDB("gender", "female");
		await wipe();
		await ensureExecutives();
		const gms = await allExecutives();
		assert.isAbove(gms.filter((gm) => gm.gender === "female").length, 0);
		g.setWithoutSavingToDB("gender", "male");
	});
});

describe("when the user's team changes", () => {
	test("the user taking over a team ends the AI GM's tenure and keeps the GM in the store", async () => {
		const before = await allExecutives();
		const aiGm = before.find((gm) => gm.tenures[0]!.tid === OTHER_TID)!;
		setPhase(PHASE.REGULAR_SEASON);
		setUserTids([USER_TID, OTHER_TID]);

		await ensureExecutives();
		const after = await allExecutives();
		const kept = after.find((gm) => gm.eid === aiGm.eid)!;
		assert.deepStrictEqual(kept.tenures[0]!.end, await now());
		assert.strictEqual(kept.firstName, aiGm.firstName);
		assert.strictEqual(after.length, before.length);
		assert.notInclude(openTids(after), OTHER_TID);
	});

	test("the user leaving a team hires a new GM whose tenure starts now", async () => {
		setUserTids([USER_TID, OTHER_TID]);
		await ensureExecutives();
		const before = await allExecutives();
		const former = before.find((gm) => gm.tenures[0]!.tid === OTHER_TID)!;
		const last = await lastEid();

		setPhase(PHASE.PLAYOFFS);
		setUserTids([USER_TID]);
		await ensureExecutives();
		const after = await allExecutives();
		const hired = after.find(
			(gm) => gm.tenures[0]!.tid === OTHER_TID && gm.eid !== former.eid,
		)!;
		assert.strictEqual(hired.eid, last + 1);
		assert.deepStrictEqual(hired.tenures[0]!.start, await now());
		assert.isDefined(
			after.find((gm) => gm.eid === former.eid)!.tenures[0]!.end,
		);
	});

	test("spectator mode hires for the user's team", async () => {
		g.setWithoutSavingToDB("spectator", true);
		await ensureExecutives();
		assert.includeMembers(openTids(await allExecutives()), [USER_TID]);
		assert.strictEqual(openTids(await allExecutives()).length, NUM_TEAMS);
	});
});

describe("league load", () => {
	test("loading the game attributes of a league with no GMs hires them", async () => {
		await wipe();
		await loadGameAttributes();
		assert.strictEqual((await allExecutives()).length, NUM_TEAMS - 1);
	});

	test("loading an up to date league writes nothing", async () => {
		const first = await allExecutives();
		const put = vi.spyOn(idb.cache.executives, "putAll");
		const add = vi.spyOn(idb.cache.executives, "addAll");
		await loadGameAttributes();
		assert.strictEqual(put.mock.calls.length + add.mock.calls.length, 0);
		assert.deepStrictEqual(await allExecutives(), first);
	});
});

describe("when a team is disabled", () => {
	test("its GM's tenure ends, and re-enabling it with nothing logged in between brings the GM back", async () => {
		await setDisabled(OTHER_TID, true);
		await ensureExecutives();
		const disabled = await allExecutives();
		assert.notInclude(openTids(disabled), OTHER_TID);

		await setDisabled(OTHER_TID, false);
		await ensureExecutives();
		const enabled = await allExecutives();
		assert.include(openTids(enabled), OTHER_TID);
		assert.strictEqual(enabled.length, disabled.length);
	});
});

describe("error isolation", () => {
	const silenceErrors = () =>
		vi.spyOn(console, "error").mockImplementation(() => {});

	test(
		"a failed name load does not stop the league from loading, and the next load hires",
		async () => {
			await initDefaults({ gender: "male", force: true });
			await wipe();
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockRejectedValue(new Error("offline"));
			const errors = silenceErrors();

			await loadGameAttributes();
			assert.strictEqual((await allExecutives()).length, 0);
			assert.strictEqual(errors.mock.calls.length, 1);

			fetchSpy.mockRestore();
			await loadGameAttributes();
			assert.strictEqual((await allExecutives()).length, NUM_TEAMS - 1);
		},
		LEAGUE_SETUP_TIMEOUT_MS,
	);

	test(
		"league creation still completes when the executives cannot be made",
		async () => {
			await initDefaults({ gender: "male", force: true });
			const fetchSpy = vi
				.spyOn(globalThis, "fetch")
				.mockRejectedValue(new Error("offline"));
			const errors = silenceErrors();

			await createLeague();
			assert.isAbove(errors.mock.calls.length, 0);
			assert.strictEqual((await allExecutives()).length, 0);

			fetchSpy.mockRestore();
			await loadGameAttributes();
			assert.strictEqual((await allExecutives()).length, NUM_TEAMS - 1);
		},
		LEAGUE_SETUP_TIMEOUT_MS,
	);

	test("a stored executive with no tenures does not stop the load, and the next load repairs", async () => {
		const errors = silenceErrors();
		const broken = { eid: 999, role: "gm" } as unknown as Executive;
		const missing = (await allExecutives()).find(
			(gm) => gm.tenures[0]!.tid === 7,
		)!;
		await idb.cache.executives.delete(missing.eid);
		await idb.cache.executives.put(broken);

		await loadGameAttributes();
		assert.strictEqual(errors.mock.calls.length, 1);
		await idb.cache.executives.delete(999);
		assert.notInclude(openTids(await allExecutives()), 7);
		await loadGameAttributes();
		assert.include(openTids(await allExecutives()), 7);
		assert.strictEqual(errors.mock.calls.length, 1);
	});
});

describe("serialization", () => {
	test("two reconciles fired at once never hand out the same eid", async () => {
		await wipe();
		await Promise.all([ensureExecutives(), ensureExecutives()]);
		const gms = await allExecutives();
		assert.strictEqual(gms.length, NUM_TEAMS - 1);
		assert.strictEqual(new Set(gms.map((gm) => gm.eid)).size, gms.length);
	});

	test("a hook's write that lands during a reconcile is not lost", async () => {
		setUserTids([USER_TID, OTHER_TID]);
		const gm = (await allExecutives()).find(
			(row) => row.tenures[0]!.tid === OTHER_TID,
		)!;
		const addQuote = (row: Executive): Executive => ({
			...row,
			quotes: [
				...row.quotes,
				{
					season: 2016,
					week: 0,
					occasion: "signing",
					text: "kept",
					frameIds: [],
				},
			],
		});
		const realGetAll = idb.cache.executives.getAll.bind(idb.cache.executives);
		let written: Promise<unknown> = Promise.resolve();
		vi.spyOn(idb.cache.executives, "getAll").mockImplementationOnce(
			async () => {
				const snapshot = await realGetAll();
				written = updateExecutive(gm.eid, addQuote);
				await new Promise((resolve) => setTimeout(resolve, 20));
				return snapshot;
			},
		);

		await ensureExecutives();
		await written;

		const after = (await allExecutives()).find((row) => row.eid === gm.eid)!;
		assert.isDefined(after.tenures[0]!.end);
		assert.deepStrictEqual(
			after.quotes.map((quote) => quote.text),
			["kept"],
		);
	});

	test("a failed run does not block the next one", async () => {
		const spy = vi
			.spyOn(idb.cache.executives, "getAll")
			.mockRejectedValueOnce(new Error("boom"));
		const failed = ensureExecutives();
		const next = ensureExecutives();
		await failed.then(
			() => assert.fail("expected a rejection"),
			() => {},
		);
		await next;
		spy.mockRestore();
	});
});

describe("a toggle with nothing in between", () => {
	test("returns the previous GM instead of hiring a new one", async () => {
		const before = await allExecutives();
		setUserTids([USER_TID, OTHER_TID]);
		await ensureExecutives();
		assert.notInclude(openTids(await allExecutives()), OTHER_TID);

		setUserTids([USER_TID]);
		await ensureExecutives();
		assert.deepStrictEqual(await allExecutives(), before);
	});
});

describe("every site where the team situation changes", () => {
	test("switching teams reconciles at once", async () => {
		await switchTo(OTHER_TID);
		const open = openTids(await allExecutives());
		assert.notInclude(open, OTHER_TID);
		assert.include(open, USER_TID);
	});

	test("disabling a team ends its GM at once", async () => {
		await disable(OTHER_TID);
		assert.notInclude(openTids(await allExecutives()), OTHER_TID);
	});

	test("the multi team mode update reconciles at once", async () => {
		await api.main.updateMultiTeamMode({ userTids: [USER_TID, OTHER_TID] });
		assert.notInclude(openTids(await allExecutives()), OTHER_TID);
	});

	test("changing spectator mode reconciles at once", async () => {
		await api.main.updateGameAttributes({ spectator: true });
		assert.include(openTids(await allExecutives()), USER_TID);
		await api.main.updateGameAttributes({ spectator: false });
		assert.notInclude(openTids(await allExecutives()), USER_TID);
	});

	test("adding a team gives it a GM at once", async () => {
		await addNewTeamToExistingLeague({
			did: g.get("divs")[0]!.did,
			region: "Test",
			name: "Added",
			abbrev: "ADD",
			pop: 1,
			imgURL: undefined,
		});
		assert.strictEqual(openTids(await allExecutives()).length, NUM_TEAMS);
	});
});

describe("during an expansion or fantasy draft", () => {
	afterEach(() => {
		g.setWithoutSavingToDB("nextPhase", undefined);
	});

	test("a change is dated by the phase the league will return to, with an event cursor", async () => {
		g.setWithoutSavingToDB("nextPhase", PHASE.REGULAR_SEASON);
		setPhase(PHASE.EXPANSION_DRAFT);
		const eid = await idb.cache.nextId("events");

		setUserTids([USER_TID, OTHER_TID]);
		await ensureExecutives();
		const ended = (await allExecutives())
			.flatMap((gm) => gm.tenures)
			.find((tenure) => tenure.tid === OTHER_TID && tenure.end)!;
		assert.deepStrictEqual(ended.end, {
			season: g.get("season"),
			phase: PHASE.REGULAR_SEASON,
			eventEid: eid,
		});
	});
});
