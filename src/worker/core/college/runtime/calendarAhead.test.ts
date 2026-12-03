import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	test,
	vi,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import * as ui from "../../../util/toUI.ts";
import { aheadStatus, type Channel, hasChannel, setChannel } from "./ahead.ts";
import {
	detach,
	listen,
	onDayOver,
	onLeagueOpen,
	onSeasonOver,
	settled,
} from "./calendar.ts";
import type { ComputeRequest } from "./compute.ts";
import type { WorkerScope } from "./computeWorker.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../io/db.ts";
import * as reveal from "./reveal.ts";
import { breathe } from "./runs.ts";
import { buildWorld } from "./world.ts";

const LID = 7847;
const SEASON = 2027;
const LEAGUE_SEED = 431;
const SEEDS = PROGRAMS.slice(0, 8);
const TIMEOUT = 120_000;
const TURNS = 5;

type Dump = Awaited<ReturnType<typeof dump>>;
type Listener = (event: MessageEvent) => void;

let built: Dump;
const ports: MessagePort[] = [];

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const restore = async (snapshot: Dump) => {
	await settled();
	discardPending();
	const names = ["players", ...COLLEGE_STORE_NAMES] as const;
	await Promise.all(names.map((store) => idb.league.clear(store)));
	const tx = idb.league.transaction(names, "readwrite");
	snapshot.players.forEach((p) => void tx.objectStore("players").put(p));
	COLLEGE_STORE_NAMES.forEach((store, i) => {
		snapshot.stores[i]!.forEach(
			(record) => void tx.objectStore(store).put(record as never),
		);
	});
	await tx.done;
};

const at = (season: number, phase: Phase) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", phase);
};

// A channel to a worker that takes every request and never answers
const silentChannel = () => {
	const requests: ComputeRequest[] = [];
	const channel: Channel = {
		post: (request) => requests.push(request),
		close: () => {},
	};
	setChannel(channel);
	return requests;
};

const seasonsOpened = (requests: ComputeRequest[]) =>
	requests
		.filter((request) => request.kind === "open")
		.map((request) => request.input.season);

const turns = async () => {
	for (let turn = 0; turn < TURNS; turn++) {
		await breathe();
	}
};

// The league worker's global scope, as far as the listener uses it
const leagueScope = () => {
	const listeners: Listener[] = [];
	const self: WorkerScope = {
		name: "",
		addEventListener: (type, listener) => {
			if (type === "message") {
				listeners.push(listener);
			}
		},
	};
	const offer = (port: MessagePort) => {
		const event = { data: { college: "channel" }, ports: [port] } as unknown;
		listeners.forEach((listener) => listener(event as MessageEvent));
	};
	return { self, offer };
};

const channel = () => {
	const { port1, port2 } = new MessageChannel();
	ports.push(port1, port2);
	return [port1, port2] as const;
};

beforeAll(async () => {
	await openFakeLeague(LID);
	await resetCache({});
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	at(SEASON, PHASE.REGULAR_SEASON);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	built = await dump();
}, TIMEOUT);

afterAll(async () => {
	await settled();
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(built);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	at(SEASON, PHASE.REGULAR_SEASON);
});

afterEach(async () => {
	await settled();
	setChannel(undefined);
	ports.splice(0).forEach((port) => port.close());
	vi.restoreAllMocks();
});

test("opening a league with a worker gives it the season in play", async () => {
	const requests = silentChannel();
	onLeagueOpen(SEEDS);
	await settled();
	assert.deepStrictEqual(seasonsOpened(requests), [SEASON]);
});

test("the end of a season gives the worker the next one", async () => {
	const requests = silentChannel();
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	assert.strictEqual(seasonsOpened(requests).at(-1), SEASON + 1);
});

test("a pro day after the season was given asks the worker for nothing more", async () => {
	const requests = silentChannel();
	onLeagueOpen(SEEDS);
	await settled();
	await onDayOver(SEEDS);
	assert.lengthOf(seasonsOpened(requests), 1);
});

test("without a worker opening a league asks the page for one", async () => {
	const asked = vi.spyOn(ui, "toUIWithoutWaiting");
	onLeagueOpen(SEEDS);
	await settled();
	assert.deepStrictEqual(asked.mock.calls, [["offerCollegeChannel", []]]);
});

test("with a worker opening a league asks the page for nothing", async () => {
	const asked = vi.spyOn(ui, "toUIWithoutWaiting");
	silentChannel();
	onLeagueOpen(SEEDS);
	await settled();
	assert.lengthOf(asked.mock.calls, 0);
});

test("with the setting off nobody is asked for a worker", async () => {
	const asked = vi.spyOn(ui, "toUIWithoutWaiting");
	g.setWithoutSavingToDB("collegeLeague", false);
	onLeagueOpen(SEEDS);
	await settled();
	assert.lengthOf(asked.mock.calls, 0);
});

test("a channel that arrives while a league is open is given the season in play", async () => {
	const [near, far] = channel();
	const requests: ComputeRequest[] = [];
	near.onmessage = ({ data }) => requests.push(data);
	const { self, offer } = leagueScope();
	listen(self);
	offer(far);
	await settled();
	await turns();

	assert.isTrue(hasChannel());
	assert.deepStrictEqual(seasonsOpened(requests), [SEASON]);
});

test("a channel that arrives with no league open is kept and given nothing", async () => {
	const [near, far] = channel();
	const requests: ComputeRequest[] = [];
	near.onmessage = ({ data }) => requests.push(data);
	g.setWithoutSavingToDB("collegeLeague", false);
	const { self, offer } = leagueScope();
	listen(self);
	offer(far);
	await settled();
	await turns();

	assert.isTrue(hasChannel());
	assert.lengthOf(seasonsOpened(requests), 0);
});

test("a worker that is lost is asked for again", async () => {
	const asked = vi.spyOn(ui, "toUIWithoutWaiting");
	vi.spyOn(console, "warn").mockImplementation(() => {});
	const [near, far] = channel();
	const requests: ComputeRequest[] = [];
	near.onmessage = ({ data }) => requests.push(data);
	const { self, offer } = leagueScope();
	listen(self);
	offer(far);
	await settled();
	await turns();
	const open = requests.find((request) => request.kind === "open")!;
	near.postMessage({ kind: "failed", id: open.id, message: "broken" });
	await turns();

	assert.isFalse(hasChannel());
	assert.deepStrictEqual(asked.mock.calls, [["offerCollegeChannel", []]]);
});

test("closing the league drops the season in play and tells the worker to stop", async () => {
	const dropped = vi.spyOn(reveal, "dropLive");
	const requests = silentChannel();
	onLeagueOpen(SEEDS);
	await settled();
	const open = requests.find((request) => request.kind === "open")!;
	assert.strictEqual(aheadStatus().season, SEASON);

	detach();

	assert.lengthOf(dropped.mock.calls, 1);
	assert.isUndefined(aheadStatus().season);
	assert.deepStrictEqual(requests.at(-1), { kind: "cancel", id: open.id });
});
