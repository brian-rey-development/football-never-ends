import { afterAll, assert, beforeAll, test } from "vitest";
import type { CollegeWeek } from "@fne/college";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	type ComputeReply,
	type ComputeRequest,
	serveCompute,
} from "./compute.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../io/db.ts";
import { slimInput } from "../io/portableInput.ts";
import { SEASON_WEEKS, REGULAR_WEEKS, encodeWeek } from "@fne/college";
import { breathe } from "./runs.ts";
import { loadSeasonInput, type SeasonInput, simulateSeason } from "./season.ts";
import { COLLEGE_SETTINGS, LEFT_TO_THE_LEAGUE } from "../ports/settings.ts";
import { buildWorld } from "./world.ts";

const LID = 7844;
const SEASON = 2026;
const LEAGUE_SEED = 818;
const SEEDS = PROGRAMS.slice(0, 8);
const PLAYED = 5;
const QUIET_TURNS = 20;

let input: SeasonInput;
let inline: CollegeWeek[];

// Both ends of a message channel, where a message arrives as a copy
const channel = () => {
	const replies: ComputeReply[] = [];
	const serve = serveCompute((reply) => replies.push(structuredClone(reply)));
	const send = (request: ComputeRequest) => serve(structuredClone(request));
	return { replies, send };
};

const open = (id: number, played = 0, through = SEASON_WEEKS) =>
	({
		kind: "open",
		id,
		input,
		played: inline.slice(0, played),
		through,
	}) as const;

const until = async (done: () => boolean) => {
	while (!done()) {
		await breathe();
	}
};

const turns = async (count: number) => {
	for (let turn = 0; turn < count; turn++) {
		await breathe();
	}
};

const ended = (replies: ComputeReply[], id: number) =>
	replies.some(
		(reply) =>
			reply.id === id && (reply.kind === "done" || reply.kind === "failed"),
	);

const weeksOf = (replies: ComputeReply[], id: number) =>
	replies.flatMap((reply) =>
		reply.kind === "week" && reply.id === id ? [reply.record] : [],
	);

const serveWhole = async (request: ComputeRequest) => {
	const { replies, send } = channel();
	send(request);
	await until(() => ended(replies, request.id));
	return replies;
};

// A worker that never opened a league knows no setting
const asBlankWorker = async <T>(work: () => Promise<T>) => {
	const known = new Set<string>([...LEFT_TO_THE_LEAGUE, "get", "getRaw"]);
	const settings = g as unknown as Record<string, unknown>;
	const removed = Object.entries(settings).filter(
		([key, value]) => !known.has(key) && typeof value !== "function",
	);
	removed.forEach(([key]) => delete settings[key]);
	try {
		return await work();
	} finally {
		Object.assign(settings, Object.fromEntries(removed));
	}
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	const full = await loadSeasonInput(SEASON);
	inline = simulateSeason(full).weeks.map((week) => encodeWeek(SEASON, week));
	input = slimInput(full);
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

test("a ping is answered", () => {
	const { replies, send } = channel();
	send({ kind: "ping", id: 7 });
	assert.deepStrictEqual(replies, [{ kind: "pong", id: 7 }]);
});

test("an opened season is answered week by week, in order, with the weeks played inline", async () => {
	const replies = await serveWhole(open(1));
	assert.deepStrictEqual(weeksOf(replies, 1), inline);
	assert.deepStrictEqual(replies.at(-1), { kind: "done", id: 1 });
	assert.lengthOf(replies, SEASON_WEEKS + 1);
});

test("a season opened after played weeks is continued with the same weeks", async () => {
	const replies = await serveWhole(open(2, PLAYED));
	assert.deepStrictEqual(weeksOf(replies, 2), inline.slice(PLAYED));
});

test("a season is played no further than asked", async () => {
	const replies = await serveWhole(open(3, 0, REGULAR_WEEKS));
	assert.deepStrictEqual(weeksOf(replies, 3), inline.slice(0, REGULAR_WEEKS));
});

test("a season that is already played through is done at once", async () => {
	const replies = await serveWhole(open(4, SEASON_WEEKS));
	assert.deepStrictEqual(replies, [{ kind: "done", id: 4 }]);
});

test("a cancelled season stops, and the next one is served", async () => {
	const { replies, send } = channel();
	send(open(5));
	await until(() => weeksOf(replies, 5).length >= 2);
	send({ kind: "cancel", id: 5 });
	const stoppedAt = weeksOf(replies, 5).length;
	await turns(QUIET_TURNS);
	assert.strictEqual(weeksOf(replies, 5).length, stoppedAt);
	assert.isFalse(ended(replies, 5));

	send(open(6, PLAYED));
	await until(() => ended(replies, 6));
	assert.deepStrictEqual(weeksOf(replies, 6), inline.slice(PLAYED));
});

test("a season opened while another is played takes its place", async () => {
	const { replies, send } = channel();
	send(open(8));
	await until(() => weeksOf(replies, 8).length >= 1);
	send(open(9, PLAYED));
	const stoppedAt = weeksOf(replies, 8).length;
	await until(() => ended(replies, 9));
	assert.strictEqual(weeksOf(replies, 8).length, stoppedAt);
	assert.deepStrictEqual(weeksOf(replies, 9), inline.slice(PLAYED));
});

test("a season that cannot be played says so, and the server goes on", async () => {
	const { replies, send } = channel();
	send({ ...open(10), input: { ...input, players: [] } });
	await until(() => ended(replies, 10));
	const last = replies.at(-1)!;
	assert.strictEqual(last.kind, "failed");
	assert.isAbove((last as { message: string }).message.length, 0);

	send({ kind: "ping", id: 11 });
	assert.deepStrictEqual(replies.at(-1), { kind: "pong", id: 11 });
});

test("a worker that never opened a league plays the same weeks", async () => {
	const replies = await asBlankWorker(() => serveWhole(open(12)));
	assert.deepStrictEqual(replies.at(-1), { kind: "done", id: 12 });
	assert.deepStrictEqual(weeksOf(replies, 12), inline);
	assert.isAbove(Object.keys(COLLEGE_SETTINGS).length, 0);
});
