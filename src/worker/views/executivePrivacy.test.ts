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
import type { GmExecutive } from "../../common/executiveTypes.ts";
import { cleanup } from "../../test/smoke-helpers.ts";
import {
	assertNoHiddenFields,
	sentinelsFor,
} from "../core/executive/testing/assertNoHiddenFields.ts";
import type { Sentinels } from "../core/executive/testing/assertNoHiddenFields.ts";
import {
	createFootballLeague,
	plantSentinels,
} from "../core/executive/testing/footballLeagueFixture.ts";
import gameAttributesToUI from "../core/league/gameAttributesToUI.ts";
import * as toUIModule from "../util/toUI.ts";
import g from "../util/g.ts";
import frontOffices from "./frontOffices.ts";
import gmView from "./gm.ts";
import { getGmStrategy } from "./gmStrategy.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import { resetExecutiveState } from "../core/executive/index.ts";

const EVERY_GM = 100;

type Loadable = {
	load: (args: never) => unknown;
};

const run = async (view: Loadable, inputs: object) =>
	(await view.load({
		inputs,
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	} as never)) as Record<string, unknown>;

let gms: GmExecutive[];
let sentinels: Sentinels;

beforeAll(async () => {
	await createFootballLeague();
	gms = await plantSentinels(EVERY_GM);
	sentinels = sentinelsFor(gms);
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

beforeEach(() => {
	resetExecutiveState();
});

afterEach(() => {
	g.setWithoutSavingToDB("godMode", false);
	vi.restoreAllMocks();
});

describe("the privacy sweep", () => {
	test("every GM has sentinel traits, quotes and memories", () => {
		assert.isAbove(gms.length, 1);
		assert.isAbove(sentinels.numbers.length, gms.length);
		assert.isAbove(sentinels.strings.length, gms.length);
	});

	test("god mode off, no view payload holds a hidden field", async () => {
		assertNoHiddenFields(await run(frontOffices, {}), sentinels);
		for (const gm of gms) {
			assertNoHiddenFields(await run(gmView, { eid: gm.eid }), sentinels);
			assertNoHiddenFields(await getGmStrategy(gm.eid), sentinels);
		}
	});

	test("god mode on, the hidden data stays under hidden", async () => {
		g.setWithoutSavingToDB("godMode", true);
		const list = await run(frontOffices, {});
		const { hidden: _hidden, ...listRest } = list;
		assertNoHiddenFields(listRest, sentinels);
		for (const gm of gms) {
			const { hidden, ...rest } = await run(gmView, { eid: gm.eid });
			assertNoHiddenFields(rest, sentinels);
			assert.throws(() => assertNoHiddenFields(hidden, sentinels));
			assertNoHiddenFields(await getGmStrategy(gm.eid), sentinels);
		}
	});

	test("nothing the views trigger sends an executives payload to the UI", async () => {
		const toUI = vi.spyOn(toUIModule, "toUI");
		await run(frontOffices, {});
		await run(gmView, { eid: gms[0]!.eid });
		await gameAttributesToUI({
			executiveQuoteUsage: { version: 1, quotes: 0 },
			season: g.get("season"),
		} as never);

		assert.isAbove(toUI.mock.calls.length, 0);
		for (const call of toUI.mock.calls) {
			assert.notInclude(JSON.stringify(call), "executive");
			assertNoHiddenFields(call, sentinels);
		}
	});
});
