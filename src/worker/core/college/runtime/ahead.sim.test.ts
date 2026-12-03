import { afterAll, afterEach, assert, beforeAll, test, vi } from "vitest";
import type { CollegeSeason, CollegeWeek } from "@fne/college";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	aheadStatus,
	type Channel,
	type ChannelOptions,
	hasChannel,
	setChannel,
	takeAhead,
} from "./ahead.ts";
import {
	type ComputeReply,
	type ComputeRequest,
	serveCompute,
} from "./compute.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending, readRecord } from "../io/db.ts";
import * as pending from "../io/pending.ts";
import { SEASON_WEEKS } from "@fne/college";
import {
	revealAll,
	revealNextWeek,
	revealThrough,
	warmSeason,
} from "./reveal.ts";
import { breathe } from "./runs.ts";
import * as season from "./season.ts";
import { loadSeasonInput, openSeason, playNextWeek } from "./season.ts";
import { buildWorld } from "./world.ts";

const LID = 7845;
const SEASON = 2026;
const LEAGUE_SEED = 819;
const SEEDS = PROGRAMS.slice(0, 8);
// Longer than a week of eight programs takes on a busy machine
const SILENCE_MS = 400;
const STOP_AFTER = 3;
const LONG_SILENCE_MS = 60_000;
const WEEK_DELAY_MS = 30;
const WEEKS_SEEN = 4;
const SLOW_OPENING_MS = SILENCE_MS * 4;
const OPENING_MS = 5000;
const SHORT_SILENCE_MS = 100;
const SHORT_OPENING_MS = 600;

type Revealed = { weeks: CollegeWeek[]; doc: CollegeSeason };

let inline: Revealed;

const revealed = async (): Promise<Revealed> => {
	const weeks: CollegeWeek[] = [];
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		weeks.push((await readRecord("collegeWeeks", [SEASON, week]))!);
	}
	return { weeks, doc: (await readRecord("collegeSeasons", SEASON))! };
};

type Wire = {
	requests: ComputeRequest[];
	// Replies the worker sent, whether or not they were let through
	sent: ComputeReply[];
	closed: () => boolean;
	lost: () => number;
	// A reply put on the channel by hand
	inject: (reply: ComputeReply) => void;
};

const wires: Wire[] = [];

const sentCount = () =>
	wires.reduce((total, wire) => total + wire.sent.length, 0);

// A worker plays on until it reads the cancel, so a test that ends first would leave it playing a week into the next test's count of played weeks
const waitForWorkersToStop = async () => {
	let before: number;
	do {
		before = sentCount();
		await breathe();
		await breathe();
	} while (sentCount() !== before);
	wires.length = 0;
};

// A worker on the far side of a channel: messages are copies and arrive in a later task. `passes` decides which replies get through.
const connect = (
	passes: (reply: ComputeReply, sent: ComputeReply[]) => boolean = () => true,
	options: ChannelOptions = { silenceMs: LONG_SILENCE_MS },
	weekDelayMs = 0,
): Wire => {
	const wire = { requests: [] as ComputeRequest[], sent: [] as ComputeReply[] };
	let closed = false;
	let lost = 0;
	const deliver = (reply: ComputeReply) => {
		wire.sent.push(reply);
		if (!closed && passes(reply, wire.sent)) {
			const delay = reply.kind === "pong" ? 0 : weekDelayMs;
			setTimeout(() => receive(structuredClone(reply)), delay);
		}
	};
	const serve = serveCompute(deliver);
	const channel: Channel = {
		post: (request) => {
			wire.requests.push(request);
			setTimeout(() => serve(structuredClone(request)), 0);
		},
		close: () => {
			closed = true;
		},
	};
	const receive = setChannel(channel, { ...options, onLost: () => lost++ });
	const connected = {
		...wire,
		closed: () => closed,
		lost: () => lost,
		inject: receive,
	};
	wires.push(connected);
	return connected;
};

const opens = (wire: Wire) =>
	wire.requests.filter((request) => request.kind === "open");

const weeksSent = (wire: Wire) =>
	wire.sent.filter((reply) => reply.kind === "week").length;

const answered = async (wire: Wire) => {
	while (!wire.sent.some((reply) => reply.kind === "pong")) {
		await breathe();
	}
	await breathe();
};

// The worker has answered the ping of the season it was given as well as the first one
const answeredTheSeason = async (wire: Wire) => {
	const pongs = () => wire.sent.filter((reply) => reply.kind === "pong").length;
	while (pongs() < 2) {
		await breathe();
	}
	await breathe();
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	await revealAll(SEASON);
	inline = await revealed();
	discardPending();
});

afterEach(async () => {
	setChannel(undefined);
	await waitForWorkersToStop();
	discardPending();
	vi.restoreAllMocks();
});

afterAll(closeFakeLeague);

test("a season revealed with a worker is the season revealed without one, and the worker played it", async () => {
	const wire = connect();
	await answered(wire);
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.lengthOf(opens(wire), 1);
	assert.strictEqual(weeksSent(wire), SEASON_WEEKS);
	assert.strictEqual(wire.lost(), 0);
});

test("a week the worker has not finished is waited for and then used", async () => {
	const played = vi.spyOn(season, "playNextWeek");
	const wire = connect(undefined, undefined, WEEK_DELAY_MS);
	await warmSeason(SEASON);
	await answered(wire);
	assert.strictEqual(await revealNextWeek(SEASON), 1);

	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, 1]),
		inline.weeks[0],
	);
	assert.isAtMost(played.mock.calls.length, SEASON_WEEKS);
});

test("a season warmed before its first week is played by the worker alone", async () => {
	const played = vi.spyOn(season, "playNextWeek");
	const wire = connect();
	await warmSeason(SEASON);
	await answered(wire);
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.lengthOf(opens(wire), 1);
	assert.strictEqual(played.mock.calls.length, SEASON_WEEKS);
});

test("the status says how many weeks the worker played", async () => {
	assert.deepStrictEqual(aheadStatus(), {
		worker: false,
		answers: false,
		weeksFromWorker: 0,
		season: undefined,
		weeksWaiting: 0,
	});
	const wire = connect();
	await warmSeason(SEASON);
	await answered(wire);
	await revealThrough(SEASON, WEEKS_SEEN);
	while (!wire.sent.some((reply) => reply.kind === "done")) {
		await breathe();
	}
	await breathe();

	assert.deepStrictEqual(aheadStatus(), {
		worker: true,
		answers: true,
		weeksFromWorker: WEEKS_SEEN,
		season: SEASON,
		weeksWaiting: SEASON_WEEKS - WEEKS_SEEN,
	});
});

test("a worker that never answers is given up once it has been silent for long enough", async () => {
	const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
	const wire = connect(() => false, { silenceMs: SILENCE_MS });
	await revealNextWeek(SEASON);
	assert.isTrue(hasChannel());
	await new Promise((resolve) => {
		setTimeout(resolve, SILENCE_MS * 2);
	});
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.isFalse(hasChannel());
	assert.strictEqual(wire.lost(), 1);
	assert.lengthOf(warned.mock.calls, 1);
});

test("a worker that has not answered yet is not waited for", async () => {
	const wire = connect(() => false);
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.isTrue(hasChannel());
	assert.strictEqual(wire.lost(), 0);
});

test("a worker that goes silent is given up, and the season goes on here with the same weeks", async () => {
	const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
	const wire = connect(
		(_reply, sent) =>
			sent.filter((r) => r.kind === "week").length <= STOP_AFTER,
		{ silenceMs: SILENCE_MS },
	);
	await answered(wire);
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.isFalse(hasChannel());
	assert.isTrue(wire.closed());
	assert.strictEqual(wire.lost(), 1);
	assert.lengthOf(warned.mock.calls, 1);
});

test("a season that fails in the worker is played here, and the channel is given up", async () => {
	const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
	const wire = connect((reply) => reply.kind !== "week");
	await answered(wire);
	const reveal = revealNextWeek(SEASON);
	while (opens(wire).length === 0) {
		await breathe();
	}
	wire.inject({ kind: "failed", id: opens(wire)[0]!.id, message: "broken" });

	assert.strictEqual(await reveal, 1);
	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, 1]),
		inline.weeks[0],
	);
	assert.isFalse(hasChannel());
	assert.lengthOf(warned.mock.calls, 1);
});

test("weeks held from before a discard are never used", async () => {
	const wire = connect();
	await answered(wire);
	await revealNextWeek(SEASON);
	const before = pending.epoch();
	while (weeksSent(wire) < SEASON_WEEKS) {
		await breathe();
	}
	discardPending();

	assert.notStrictEqual(pending.epoch(), before);
	assert.isUndefined(await takeAhead(SEASON, pending.epoch(), 2));
	await revealAll(SEASON);
	assert.deepStrictEqual(await revealed(), inline);
	assert.lengthOf(opens(wire), 2);
});

test("a week before one already taken is not handed out", async () => {
	const wire = connect();
	await answered(wire);
	await revealNextWeek(SEASON);
	while (weeksSent(wire) < SEASON_WEEKS) {
		await breathe();
	}
	await breathe();
	const epoch = pending.epoch();

	assert.strictEqual((await takeAhead(SEASON, epoch, 4))?.week, 4);
	assert.isUndefined(await takeAhead(SEASON, epoch, 3));
	assert.strictEqual((await takeAhead(SEASON, epoch, 5))?.week, 5);
});

test("without a channel nothing is asked for and the season is played here", async () => {
	const state = openSeason(await loadSeasonInput(SEASON));
	assert.strictEqual(playNextWeek(state).week, 1);
	assert.isFalse(hasChannel());
	assert.isUndefined(await takeAhead(SEASON, pending.epoch(), 1));
});

test("a worker that is slow to play its first week is not taken for gone", async () => {
	const wire = connect(
		undefined,
		{ silenceMs: SILENCE_MS, openingMs: OPENING_MS },
		SLOW_OPENING_MS,
	);
	await warmSeason(SEASON);
	await answeredTheSeason(wire);
	assert.strictEqual(await revealNextWeek(SEASON), 1);

	assert.isTrue(hasChannel());
	assert.strictEqual(wire.lost(), 0);
	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, 1]),
		inline.weeks[0],
	);
});

test("a worker that plays no first week within the opening allowance is given up", async () => {
	vi.spyOn(console, "warn").mockImplementation(() => {});
	const wire = connect((reply) => reply.kind === "pong", {
		silenceMs: SHORT_SILENCE_MS,
		openingMs: SHORT_OPENING_MS,
	});
	await warmSeason(SEASON);
	await answeredTheSeason(wire);
	const started = performance.now();
	await revealNextWeek(SEASON);

	assert.isAtLeast(performance.now() - started, SHORT_OPENING_MS * 0.8);
	assert.strictEqual(wire.lost(), 1);
});
