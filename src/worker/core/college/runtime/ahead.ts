import type { CollegeWeek } from "@fne/college";
import type { ComputeReply, ComputeRequest, Post } from "./compute.ts";
import { slimInput } from "../io/portableInput.ts";
import {
	SEASON_WEEKS,
	decodeWeek,
	encodeWeek,
	type WeekResult,
} from "@fne/college";
import type { SeasonState } from "./season.ts";
// The league worker's end of the channel to the worker that plays college games. `close` is called once, when the channel is given up.
export type Channel = { post: Post<ComputeRequest>; close: () => void };

export type ChannelOptions = {
	// How long a week in flight may stay silent before the worker is taken for gone. A week of 65 games takes a third of a second on a fast machine.
	silenceMs?: number;
	// How long the worker may take to play the first week of a season it was given, which includes reading the season. Only a worker that has played a week is held to `silenceMs`.
	openingMs?: number;
	onLost?: () => void;
};

type Waiter = { week: number; resolve: (week?: WeekResult) => void };

// A season the worker is playing: the weeks that arrived and were not taken yet, kept as records
type Ahead = {
	id: number;
	season: number;
	epoch: number;
	weeks: Map<number, CollegeWeek>;
	ended: boolean;
	// The worker has sent something of this season, so it has read it
	started: boolean;
};

const DEFAULT_SILENCE_MS = 3000;
const DEFAULT_OPENING_MS = 20_000;
const FIRST_PING = 0;

const state: {
	channel?: Channel;
	options: ChannelOptions;
	// A worker that has answered since it was last asked for something. Until then nothing waits for it: it may still be loading, or its tab may be gone.
	alive: boolean;
	askedAt: number;
	ahead?: Ahead;
	waiter?: Waiter;
	silence?: ReturnType<typeof setTimeout>;
	nextId: number;
	// Weeks of this channel that were used in place of playing them here
	used: number;
} = { options: {}, alive: false, askedAt: 0, nextId: FIRST_PING + 1, used: 0 };

const settle = (week?: WeekResult) => {
	clearTimeout(state.silence);
	const waiter = state.waiter;
	state.waiter = undefined;
	state.used += week ? 1 : 0;
	waiter?.resolve(week);
};

// For the console and the benchmarks
/** @internal console and benchmark readout */
export const aheadStatus = () => ({
	worker: state.channel !== undefined,
	answers: state.alive,
	weeksFromWorker: state.used,
	season: state.ahead?.season,
	weeksWaiting: state.ahead?.weeks.size ?? 0,
});

// Stops the season being played ahead. The weeks it holds are never used.
export const dropAhead = () => {
	if (state.ahead && !state.ahead.ended) {
		state.channel?.post({ kind: "cancel", id: state.ahead.id });
	}
	state.ahead = undefined;
	settle();
};

const lose = (why: string) => {
	const { channel, options } = state;
	if (!channel) {
		return;
	}
	console.warn(`College league: the worker that plays ahead is gone (${why})`);
	state.ahead = undefined;
	state.channel = undefined;
	state.alive = false;
	settle();
	channel.close();
	options.onLost?.();
};

// For whoever learns by other means that the far side of the channel is gone
export const giveUp = (channel: Channel, why: string) => {
	if (state.channel === channel) {
		lose(why);
	}
};

const silenceLimit = () => state.options.silenceMs ?? DEFAULT_SILENCE_MS;

// A worker that answered but has sent nothing of its season is still reading it
const quietLimit = () =>
	state.ahead?.started === false
		? (state.options.openingMs ?? DEFAULT_OPENING_MS)
		: silenceLimit();

const armSilence = () => {
	clearTimeout(state.silence);
	state.silence = setTimeout(() => lose("it stopped answering"), quietLimit());
};

// Every request starts with a ping, which an idle worker answers at once
const ask = (channel: Channel, id: number) => {
	state.alive = false;
	state.askedAt = performance.now();
	channel.post({ kind: "ping", id });
};

// A worker that has not answered is given up once it has been asked for longer than a week may take
const answers = () => {
	if (!state.alive && performance.now() - state.askedAt > silenceLimit()) {
		lose("it never answered");
	}
	return state.alive;
};

const onWeek = (ahead: Ahead, record: CollegeWeek) => {
	if (state.waiter?.week === record.week) {
		settle(decodeWeek(record));
		return;
	}
	ahead.weeks.set(record.week, record);
};

type SeasonReply = Exclude<ComputeReply, { kind: "pong" }>;

const aheadOf = (reply: ComputeReply) =>
	reply.kind !== "pong" && state.ahead?.id === reply.id
		? state.ahead
		: undefined;

const onSeasonReply = (ahead: Ahead, reply: SeasonReply) => {
	if (reply.kind === "week") {
		onWeek(ahead, reply.record);
	} else if (reply.kind === "done") {
		ahead.ended = true;
		settle();
	} else {
		lose(`a season failed there: ${reply.message}`);
	}
};

const onReply = (channel: Channel) => (reply: ComputeReply) => {
	if (state.channel !== channel) {
		return;
	}
	state.alive = true;
	const ahead = aheadOf(reply);
	if (ahead) {
		ahead.started = true;
	}
	if (state.waiter) {
		armSilence();
	}
	if (ahead && reply.kind !== "pong") {
		onSeasonReply(ahead, reply);
	}
};

// Takes a new channel, or none. Returns what the channel has to call with every message that arrives on it.
export const setChannel = (
	channel: Channel | undefined,
	options: ChannelOptions = {},
) => {
	dropAhead();
	state.channel?.close();
	state.channel = channel;
	state.options = options;
	state.alive = false;
	state.used = 0;
	if (!channel) {
		return () => {};
	}
	ask(channel, FIRST_PING);
	return onReply(channel);
};

export const hasChannel = () => state.channel !== undefined;

const isFor = (ahead: Ahead | undefined, season: number, epoch: number) =>
	ahead?.season === season && ahead.epoch === epoch;

// Asks the worker for the weeks after those the state holds. A season that is already being played ahead is left alone.
export const playAhead = (epoch: number, { input, sim }: SeasonState) => {
	if (!state.channel || isFor(state.ahead, input.season, epoch)) {
		return;
	}
	dropAhead();
	const id = state.nextId++;
	ask(state.channel, id);
	state.ahead = {
		id,
		season: input.season,
		epoch,
		weeks: new Map(),
		ended: false,
		started: false,
	};
	state.channel.post({
		kind: "open",
		id,
		input: slimInput(input),
		played: sim.weeks.map((week) => encodeWeek(input.season, week)),
		through: SEASON_WEEKS,
	});
};

const waitFor = (week: number) =>
	new Promise<WeekResult | undefined>((resolve) => {
		settle();
		state.waiter = { week, resolve };
		armSilence();
	});

// Takes the week out of what the worker sent, with every week before it
const taken = (ahead: Ahead, week: number) => {
	const record = ahead.weeks.get(week);
	for (const held of [...ahead.weeks.keys()].filter((w) => w <= week)) {
		ahead.weeks.delete(held);
	}
	return record;
};

// A week the worker has passed will not come again, and one of a worker that has not answered is not waited for
const stillComing = (ahead: Ahead, week: number) =>
	!ahead.ended && ![...ahead.weeks.keys()].some((w) => w > week) && answers();

// The week as the worker played it: at once when it has arrived, after a wait when it is on its way, and undefined when it has to be played here
export const takeAhead = (
	season: number,
	epoch: number,
	week: number,
): Promise<WeekResult | undefined> => {
	const ahead = state.ahead;
	if (!ahead || !isFor(ahead, season, epoch)) {
		return Promise.resolve(undefined);
	}
	const record = taken(ahead, week);
	if (record) {
		state.used += 1;
		return Promise.resolve(decodeWeek(record));
	}
	return stillComing(ahead, week) ? waitFor(week) : Promise.resolve(undefined);
};
