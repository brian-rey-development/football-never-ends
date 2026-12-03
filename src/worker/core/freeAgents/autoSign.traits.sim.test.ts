import { makeSeededRandom, last } from "@fne/kernel";
import { isGm, isOwner, resetExecutiveState } from "../executive/index.ts";
import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	describe,
	test,
	vi,
} from "vitest";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { LEAGUE_DATABASE_VERSION } from "../../../common/constants.ts";
import type {
	GmExecutive,
	ExecutiveTraits,
} from "../../../common/executiveTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import { withSeededRandom } from "../../../test/helpers.ts";
import { cleanup } from "../../../test/smoke-helpers.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import "../../index.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import type { Executive } from "../../../common/executiveTypes.ts";
import { withTraits } from "../../../test/gmFixtures.ts";
import autoSign from "./autoSign.ts";
import { createStream } from "../league/createStream/index.ts";
import loadGameAttributes from "../league/loadGameAttributes.ts";
import { maxYearsForAge } from "../executive/testing/internals.ts";
import { NEUTRAL_TRAITS } from "../executive/testing/internals.ts";
import { NEUTRAL_OWNER_TRAITS } from "../executive/testing/internals.ts";

const STARTING_SEASON = 2016;
const USER_TID = 0;
const NUM_DAYS = 12;
const SEED = 99;
const MIDPOINT_RISK = 0.75;
const HALF_YEAR_SHIFT = 0.5;
const TOLERANCE = 0.15;

type Signing = { pid: number; tid: number; amount: number; exp: number };
type Snapshot = { players: Player[]; teams: Team[] };

let snapshot: Snapshot;
let executives: GmExecutive[];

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
			name: "AutoSign",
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

const takeSnapshot = async (): Promise<Snapshot> => ({
	players: structuredClone(await idb.cache.players.getAll()),
	teams: structuredClone(await idb.cache.teams.getAll()),
});

const restore = async () => {
	for (const p of structuredClone(snapshot.players)) {
		await idb.cache.players.put(p);
	}
	for (const t of structuredClone(snapshot.teams)) {
		await idb.cache.teams.put(t);
	}
};

const setAllTraits = async (traits: ExecutiveTraits) => {
	for (const gm of executives) {
		await idb.cache.executives.put({ ...gm, traits });
	}
};

// A drawn GM also feels his owner's pull and the hot seat, so a centered front office has a centered owner and no pressure too
const centerFrontOffices = async () => {
	for (const person of await idb.cache.executives.getAll()) {
		if (isGm(person)) {
			await idb.cache.executives.put({
				...person,
				traits: NEUTRAL_TRAITS,
				tenures: person.tenures.map(
					({ pressure: _pressure, ...tenure }) => tenure,
				),
			});
		} else if (isOwner(person)) {
			await idb.cache.executives.put({
				...person,
				traits: NEUTRAL_OWNER_TRAITS,
			});
		}
	}
	resetExecutiveState();
};

const restoreExecutives = async (people: readonly Executive[]) => {
	for (const person of structuredClone(people)) {
		await idb.cache.executives.put(person);
	}
	resetExecutiveState();
};

const runDays = async () => {
	await restore();
	const firstEid = await idb.cache.nextId("events");
	const random = makeSeededRandom(SEED);
	let draws = 0;
	vi.spyOn(Math, "random").mockImplementation(() => {
		draws += 1;
		return random();
	});
	for (let day = 0; day < NUM_DAYS; day++) {
		await autoSign();
	}
	vi.restoreAllMocks();
	const events = await idb.cache.events.getAll();
	const signings = events.flatMap((e): Signing[] =>
		e.eid >= firstEid && e.type === "freeAgent"
			? [
					{
						pid: e.pids[0]!,
						tid: e.tids[0]!,
						amount: e.contract!.amount,
						exp: e.contract!.exp,
					},
				]
			: [],
	);
	return { signings, draws };
};

const withoutExp = (signings: Signing[]) =>
	signings.map(({ exp: _exp, ...rest }) => rest);

const yearsOf = (s: Signing) => s.exp - getContractStartSeason() + 1;

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await withSeededRandom(SEED, createLeague);
	executives = (await idb.cache.executives.getAll()).filter(isGm);
	snapshot = await takeSnapshot();
});
afterAll(cleanup);

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
});

describe("neutrality", () => {
	test("off, neutral and extreme with no executives give the same signings and the same draws", async () => {
		setTraitMode("off");
		const off = await runDays();
		assert.isAbove(off.signings.length, 10);

		setTraitMode("neutral");
		const neutral = await runDays();

		setTraitMode("drawn");
		const people = structuredClone(await idb.cache.executives.getAll());
		await centerFrontOffices();
		const centered = await runDays();
		await restoreExecutives(people);

		await idb.cache.executives.clear();
		setTraitMode("extreme");
		const extremeWithoutGms = await runDays();
		await idb.cache.executives.addAll(executives);

		for (const other of [neutral, centered, extremeWithoutGms]) {
			assert.deepStrictEqual(other.signings, off.signings);
			assert.strictEqual(other.draws, off.draws);
		}
	});

	test("the user's team signs nobody", async () => {
		setTraitMode("extreme");
		const { signings } = await runDays();
		assert.isAbove(signings.length, 0);
		assert.isFalse(signings.some((s) => s.tid === USER_TID));
	});
});

describe("contract years", () => {
	const deltas = async (traits: ExecutiveTraits) => {
		setTraitMode("neutral");
		const base = await runDays();
		setTraitMode("drawn");
		await setAllTraits(traits);
		const shifted = await runDays();
		await setAllTraits(NEUTRAL_TRAITS);
		return { base, shifted };
	};

	// The shift is capped by the room to the nearer league bound, so a deal at
	// either bound never moves and the league mean of contract years holds.
	const roomOf = (exp: number) => {
		const start = getContractStartSeason();
		const min = start + g.get("minContractLength") - 1;
		const max = start + g.get("maxContractLength") - 1;
		return Math.max(0, Math.min(exp - min, max - exp));
	};

	const ageAtStart = (pid: number) =>
		getContractStartSeason() -
		snapshot.players.find((p) => p.pid === pid)!.born.year;

	// A longer deal also has to fit the limit for the player's age
	const canStretch = (s: Signing) =>
		roomOf(s.exp) >= 1 && yearsOf(s) + 1 <= maxYearsForAge(ageAtStart(s.pid));

	test("a risk tolerant GM signs the same players for one year longer when the deal has room and the player is young enough", async () => {
		const { base, shifted } = await deltas(withTraits({ riskTolerance: 1 }));
		assert.deepStrictEqual(
			withoutExp(shifted.signings),
			withoutExp(base.signings),
		);
		assert.strictEqual(shifted.draws, base.draws);
		shifted.signings.forEach((s, i) => {
			const baseExp = base.signings[i]!.exp;
			assert.strictEqual(
				s.exp,
				baseExp + (canStretch(base.signings[i]!) ? 1 : 0),
			);
		});
	});

	test("no deal is stretched past the limit for the player's age", async () => {
		const { base, shifted } = await deltas(withTraits({ riskTolerance: 1 }));
		shifted.signings.forEach((s, i) => {
			const asked = base.signings[i]!;
			const limit = Math.max(yearsOf(asked), maxYearsForAge(ageAtStart(s.pid)));
			assert.isAtMost(yearsOf(s), limit);
		});
		// Whether the limit binds depends on the pool, so the guard itself is covered in decisionKnobs.test.ts
		assert.isAbove(base.signings.filter(canStretch).length, 0);
	});

	test("a risk averse GM signs one year shorter when the deal has room, never below the minimum", async () => {
		const { base, shifted } = await deltas(withTraits({ riskTolerance: 0 }));
		const minLength = g.get("minContractLength");
		shifted.signings.forEach((s, i) => {
			const baseExp = base.signings[i]!.exp;
			assert.strictEqual(s.exp, baseExp - (roomOf(baseExp) >= 1 ? 1 : 0));
			assert.isAtLeast(yearsOf(s), minLength);
		});
	});

	test("a half step shifts about half the deals that have room by one year", async () => {
		const { base, shifted } = await deltas(
			withTraits({ riskTolerance: MIDPOINT_RISK }),
		);
		const moved = shifted.signings.filter(
			(s, i) => s.exp !== base.signings[i]!.exp,
		);
		const withRoom = base.signings.filter(canStretch);
		assert.isAbove(withRoom.length, 0);
		assert.closeTo(
			moved.length / withRoom.length,
			HALF_YEAR_SHIFT,
			TOLERANCE * 2,
		);
	});

	test("the player's amount never changes", async () => {
		const { base, shifted } = await deltas(
			withTraits({ riskTolerance: 1, capDiscipline: 0.5 }),
		);
		assert.deepStrictEqual(
			shifted.signings.map((s) => s.amount),
			base.signings.map((s) => s.amount),
		);
	});
});
