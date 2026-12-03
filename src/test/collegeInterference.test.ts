import { makeSeededRandom } from "@fne/kernel";
import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { isDeepStrictEqual } from "./deepEqual.ts";
import { COLLEGE_PID_BASE, PLAYER } from "../common/constants.ts";
import type { Player } from "../common/types/player.ts";
import api from "../worker/api/index.ts";
import { envFlag, envInteger } from "./engine/calibrationNode.ts";
import { setStaleRowChecks } from "../worker/db/CacheIndexes.ts";
import { settled } from "../worker/core/college/runtime/calendar.ts";
import { PROGRAMS } from "../common/collegePrograms.ts";
import {
	forEachCollegePlayer,
	readWaitingPlayers,
} from "../worker/core/college/io/db.ts";
import college from "../worker/core/college/index.ts";
import { exportCollege } from "../worker/core/college/io/portable.ts";
import { SEASON_WEEKS } from "@fne/college";
import { collegeShare } from "../worker/core/college/io/draftContext.ts";
import { keepGeneratedClasses } from "../worker/core/college/draft/fromCollege.ts";
import { basePoolSize } from "../worker/core/college/draft/poolSize.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import * as views from "../worker/views/index.ts";
import { makeCollegeRows, storeCollegeRows } from "./collegeFixtures.ts";
import { getFingerprint } from "./simProfile.ts";
import {
	closeMeta,
	createAndSim,
	removeLeague,
	STARTING_SEASON,
} from "./smoke-helpers.ts";
import remove from "../worker/core/player/remove.ts";

// Run with COLLEGE_SIM=1, see tools/profile/README.md
const enabled = envFlag("COLLEGE_SIM");
const ROWS = envInteger("COLLEGE_SIM_ROWS") ?? 2000;
const SEED = envInteger("COLLEGE_SIM_SEED") ?? 1;
const FIXTURE_SEED = 4242;
const TIMEOUT_MS = 30 * 60 * 1000;

type Params = Record<string, unknown>;
type LooseView = {
	processInputs?: (params: Params, ctx: unknown) => unknown;
	load: (args: Params) => unknown;
};
type Run = { fingerprint: string; views: Record<string, unknown> };

// Every pro view that reads players the cache does not hold, with the parameters that reach furthest
const VIEW_CALLS: [string, unknown, Params][] = [
	["career leaders", views.leaders, { season: "career" }],
	["career player stats", views.playerStats, { season: "career" }],
	["hall of fame", views.hallOfFame, {}],
	["awards records", views.awardsRecords, {}],
	["free agents", views.freeAgents, {}],
	["colleges", views.colleges, {}],
	["relatives", views.relatives, {}],
	["draft classes", views.frivolitiesDraftClasses, {}],
	["best undrafted players", views.most, { type: "at_pick", arg: "undrafted" }],
	["best progs", views.most, { type: "progs" }],
	["most games injured", views.most, { type: "games_injured" }],
	["biggest steals", views.most, { type: "steals" }],
	["oldest former players", views.most, { type: "oldest_former_players" }],
	["watch list", views.watchList, {}],
	["notes", views.notes, { type: "player" }],
];

// The views are called the way the router calls them, with inputs whose exact type differs for each
const asLoose = (view: unknown) => view as LooseView;

const loadView = (view: unknown, params: Params) => {
	const { processInputs, load } = asLoose(view);
	return load({
		inputs: processInputs ? processInputs(params, {}) : {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	});
};

const searchRookies = () => {
	const { processInputs } = asLoose(views.advancedPlayerSearch);
	const inputs = processInputs?.({}, {});
	return api.main.advancedPlayerSearch(
		inputs as Parameters<typeof api.main.advancedPlayerSearch>[0],
	);
};

const leakList = async () => {
	const outputs: Record<string, unknown> = {};
	for (const [name, view, params] of VIEW_CALLS) {
		outputs[name] = await loadView(view, params);
	}
	outputs["players for relatives"] = await api.main.loadRetiredPlayers();
	outputs["players for scheduled events"] =
		await api.main.getPlayersForScheduledEvents();
	outputs["player search"] = await searchRookies();
	return outputs;
};

// Views that show college players on purpose, or that reach the list of leagues
const NOT_A_PRO_VIEW =
	/^(college(?!s$)|achievements$|dashboard$|globalSettings$|newLeague$|exhibition)/;
// Enough of the game that a broken harness, where every view throws, cannot pass for a clean one
const MIN_VIEWS_LOADED = 60;

const isView = (view: unknown): view is LooseView =>
	typeof view === "object" && view !== null && "load" in view;

// Every pro view the game has, called with no parameters. One that cannot load that way is named, and the rest are still read.
const loadEveryProView = async () => {
	const outputs: Record<string, unknown> = {};
	const failed: string[] = [];
	for (const [name, view] of Object.entries(views)) {
		if (NOT_A_PRO_VIEW.test(name) || !isView(view)) {
			continue;
		}
		try {
			outputs[name] = await loadView(view, {});
		} catch {
			failed.push(name);
		}
	}
	return { outputs, failed };
};

const seedGlobal = (seed: number) => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	return () => {
		Math.random = original;
	};
};

// One seeded season from a new league. Everything installed here is undone, because test files share one worker.
const runSeason = async (
	prepare?: () => Promise<void>,
	inspect?: () => Promise<void>,
): Promise<Run> => {
	const undos = [seedGlobal(SEED), setStaleRowChecks(false)];
	try {
		await createAndSim({ numSeasons: 1, afterCreate: prepare });
		await inspect?.();
		return { fingerprint: await getFingerprint(), views: await leakList() };
	} finally {
		for (const undo of undos.reverse()) {
			undo();
		}
		await removeLeague();
	}
};

// The setting stays off, so the hooks of the pro calendar are called at every day and do nothing
const addCollegeRows = async () => {
	await storeCollegeRows(makeCollegeRows(ROWS, g.get("season"), FIXTURE_SEED));
};

// The whole thing: a world of every program, built before the first pro day and played beside the pro season
const addLivingWorld = async () => {
	const started = performance.now();
	g.setWithoutSavingToDB("collegeLeague", true);
	college.onLeagueOpen();
	await settled();
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	console.log(`college world built in ${seconds} s`);
};

const removeGeneratedClasses = async () => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	await remove(prospects.map((p) => p.pid));
};

const collegePids = async () => {
	const pids = (await readWaitingPlayers()).map((p) => p.pid);
	await forEachCollegePlayer((batch) => {
		pids.push(...batch.map((p) => p.pid));
	});
	return new Set(pids);
};

// Every player id anywhere in the output of a view
const pidsIn = (value: unknown, found = new Set<number>()) => {
	if (value === null || typeof value !== "object") {
		return found;
	}
	for (const [key, inner] of Object.entries(value)) {
		if (key === "pid" && typeof inner === "number") {
			found.add(inner);
		}
		pidsIn(inner, found);
	}
	return found;
};

// A default draft has 224 picks and 93% of a class comes from college
const MIN_DRAFTED_FROM_COLLEGE = 180;
// A player who took no snap and was never hurt in a season has no line for it, and a new world has one played season behind it
const MAX_UNSEEN_SHARE = 0.05;
const MEGABYTE = 1_000_000;

const logExportSize = async () => {
	const started = performance.now();
	const exported = (await exportCollege())!;
	const sizes = Object.entries(exported).map(
		([part, value]) =>
			`${part} ${(JSON.stringify(value).length / MEGABYTE).toFixed(1)}`,
	);
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	console.log(`college export in MB, ${seconds} s: ${sizes.join(", ")}`);
};

const collegeState = async () => {
	const played = STARTING_SEASON;
	const doc = await college.service.getSeason(played);
	const teams = await college.service.getTeams();
	const next = await college.service.getRoster(played + 1);
	await logExportSize();
	return { doc, teams, next };
};

describe.skipIf(!enabled)("college rows beside a pro season", () => {
	let control: Run;
	let withRows: Run;

	beforeAll(async () => {
		control = await runSeason();
	}, TIMEOUT_MS);

	afterAll(closeMeta);

	test(
		"two runs with the same seed give the same season",
		{ timeout: TIMEOUT_MS },
		async () => {
			const again = await runSeason();
			assert.strictEqual(again.fingerprint, control.fingerprint);
			assert.deepStrictEqual(again.views, control.views);
		},
	);

	test(
		"college rows do not change the pro season",
		{ timeout: TIMEOUT_MS },
		async () => {
			withRows = await runSeason(addCollegeRows);
			assert.strictEqual(withRows.fingerprint, control.fingerprint);
		},
	);

	test("no pro view shows a college row", () => {
		const changed = Object.keys(control.views).filter(
			(name) => !isDeepStrictEqual(withRows.views[name], control.views[name]),
		);
		assert.deepStrictEqual(changed, []);
	});

	// A league whose classes come from college drafts other players than one without, so the two seasons are compared with the generator still supplying the classes. That proves the college world takes no pro random numbers and changes no pro state.
	test(
		"a living college world, played beside the pro season, does not change it",
		{ timeout: TIMEOUT_MS },
		async () => {
			let state: Awaited<ReturnType<typeof collegeState>> | undefined;
			const undo = keepGeneratedClasses(true);
			const living = await runSeason(addLivingWorld, async () => {
				state = await collegeState();
			}).finally(undo);
			assert.strictEqual(living.fingerprint, control.fingerprint);
			const changed = Object.keys(control.views).filter(
				(name) => !isDeepStrictEqual(living.views[name], control.views[name]),
			);
			assert.deepStrictEqual(changed, []);
			assert.strictEqual(state!.teams.length, PROGRAMS.length);
			assert.strictEqual(state!.doc?.revealedWeek, SEASON_WEEKS);
			assert.isTrue(state!.doc?.closed);
			assert.isDefined(state!.doc?.postseason?.champion);
			assert.isDefined(state!.next);
		},
	);

	test(
		"a league with no generated classes drafts the players who left college and signs some the draft passed over",
		{ timeout: TIMEOUT_MS },
		async () => {
			let fromCollege: Player[] = [];
			let inCollege = new Set<number>();
			let poolSize = 0;
			let everyView: Awaited<ReturnType<typeof loadEveryProView>> | undefined;
			const living = await runSeason(
				async () => {
					await removeGeneratedClasses();
					await addLivingWorld();
				},
				async () => {
					fromCollege = (await idb.cache.players.getAll()).filter(
						(p) => p.pid >= COLLEGE_PID_BASE,
					);
					inCollege = await collegePids();
					poolSize = collegeShare(basePoolSize());
					everyView = await loadEveryProView();
				},
			);
			const drafted = fromCollege.filter((p) => p.draft.round > 0);
			const passedOver = fromCollege.filter((p) => p.draft.round === 0);
			const signed = passedOver.filter((p) => p.tid >= 0);
			console.log(
				`from college after one season: ${drafted.length} drafted, ${passedOver.length} passed over, ${signed.length} of them on a roster`,
			);
			assert.isAbove(inCollege.size, PROGRAMS.length);
			assert.deepStrictEqual(
				[...pidsIn(living.views)].filter((pid) => inCollege.has(pid)),
				[],
			);
			const loaded = Object.keys(everyView!.outputs);
			console.log(
				`pro views read for college players: ${loaded.length}, could not load without parameters: ${everyView!.failed.join(", ") || "none"}`,
			);
			assert.isAbove(loaded.length, MIN_VIEWS_LOADED);
			assert.deepStrictEqual(
				loaded.filter((name) =>
					[...pidsIn(everyView!.outputs[name])].some((pid) =>
						inCollege.has(pid),
					),
				),
				[],
			);
			const arrived = pidsIn(everyView!.outputs);
			assert.isAbove(
				fromCollege.filter((p) => arrived.has(p.pid)).length,
				MIN_DRAFTED_FROM_COLLEGE,
			);
			assert.isAbove(drafted.length, MIN_DRAFTED_FROM_COLLEGE);
			// The players a draft leaves in its pool are passed over too, so only a count above them shows that the undrafted class arrived
			assert.isAbove(passedOver.length, poolSize - drafted.length);
			assert.isAbove(signed.length, 0);
			const unseen = (rows: Player[]) =>
				rows.filter((p) => p.collegeCareer!.seasons.length === 0).length;
			console.log(
				`with no college season on record: ${unseen(drafted)} drafted, ${unseen(passedOver)} passed over`,
			);
			assert.isAtMost(unseen(drafted), drafted.length * MAX_UNSEEN_SHARE);
			for (const p of fromCollege) {
				assert.strictEqual(p.draft.year, STARTING_SEASON);
				assert.isUndefined(p.collegeCareer!.left);
				assert.notStrictEqual(p.tid, PLAYER.COLLEGE);
			}
		},
	);
});
