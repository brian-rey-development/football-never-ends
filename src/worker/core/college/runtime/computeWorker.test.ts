import { afterAll, afterEach, assert, beforeAll, test, vi } from "vitest";
import type { CollegeWeek } from "@fne/college";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { hasChannel, setChannel } from "./ahead.ts";
import type { ComputeReply } from "./compute.ts";
import {
	acceptPort,
	listenForCollege,
	serveOn,
	type WorkerScope,
} from "./computeWorker.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending, readRecord } from "../io/db.ts";
import { SEASON_WEEKS } from "@fne/college";
import { revealAll, warmSeason } from "./reveal.ts";
import { breathe } from "./runs.ts";
import * as season from "./season.ts";
import { buildWorld } from "./world.ts";

const LID = 7846;
const SEASON = 2026;
const LEAGUE_SEED = 820;
const SEEDS = PROGRAMS.slice(0, 8);
const TURNS = 5;

type Listener = (event: MessageEvent) => void;

const ports: MessagePort[] = [];
let inline: CollegeWeek[];

const channel = () => {
	const { port1, port2 } = new MessageChannel();
	ports.push(port1, port2);
	return [port1, port2] as const;
};

const revealed = async () => {
	const weeks: CollegeWeek[] = [];
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		weeks.push((await readRecord("collegeWeeks", [SEASON, week]))!);
	}
	return weeks;
};

const turns = async (count = TURNS) => {
	for (let turn = 0; turn < count; turn++) {
		await breathe();
	}
};

const heard = (port: MessagePort) => {
	const messages: unknown[] = [];
	port.onmessage = ({ data }) => messages.push(data);
	return messages;
};

// A worker global scope, as far as the listener uses it
const scope = (name: string) => {
	const listeners = new Map<string, Listener[]>();
	const closed = { count: 0 };
	const self: WorkerScope = {
		name,
		addEventListener: (type, listener) => {
			listeners.set(type, [...(listeners.get(type) ?? []), listener]);
		},
		close: () => {
			closed.count += 1;
		},
	};
	const send = (type: string, data: unknown, port?: MessagePort) => {
		const event = { data, ports: port ? [port] : [] } as unknown;
		listeners.get(type)?.forEach((listener) => listener(event as MessageEvent));
	};
	return { self, send, closed };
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
	ports.splice(0).forEach((port) => port.close());
	await turns(2);
	discardPending();
	vi.restoreAllMocks();
});

afterAll(closeFakeLeague);

test("a port that is served answers a ping", async () => {
	const [near, far] = channel();
	serveOn(far);
	const replies = heard(near);
	near.postMessage({ kind: "ping", id: 3 });
	await turns();
	assert.deepStrictEqual(replies, [{ kind: "pong", id: 3 }]);
});

test("the league worker takes the first port as its channel and declines a second", async () => {
	const [first, firstFar] = channel();
	const [second, secondFar] = channel();
	const declined = heard(secondFar);
	serveOn(firstFar);

	assert.isTrue(acceptPort(first));
	assert.isFalse(acceptPort(second));
	await turns();
	assert.isTrue(hasChannel());
	assert.deepStrictEqual(declined, [{ kind: "declined" }]);
});

test("a worker whose port is declined closes itself", async () => {
	const [near, far] = channel();
	let closed = 0;
	serveOn(far, () => closed++);
	near.postMessage({ kind: "declined" });
	await turns();
	assert.strictEqual(closed, 1);
});

test("a message that is not for the college league is ignored by both kinds of worker", () => {
	const league = scope("");
	const compute = scope("college");
	listenForCollege(league.self, {});
	listenForCollege(compute.self, {});
	const [port] = channel();
	league.send("message", ["realtimeUpdate", 1], port);
	compute.send("message", ["realtimeUpdate", 1], port);
	league.send("message", { college: "channel" });

	assert.isFalse(hasChannel());
	assert.strictEqual(compute.closed.count, 0);
});

test("the worker named college serves, and the league worker only accepts", async () => {
	const league = scope("");
	const compute = scope("college");
	listenForCollege(league.self, {});
	listenForCollege(compute.self, {});
	const [a, b] = channel();
	league.send("message", { college: "serve" }, a);
	compute.send("message", { college: "channel" }, b);
	await turns();
	assert.isFalse(hasChannel());
});

test("a shared worker hears a tab on the port of its connection", () => {
	const league = scope("");
	let accepted = 0;
	listenForCollege(league.self, { onChannel: () => accepted++ });
	const [tab, tabFar] = channel();
	const [offered] = channel();
	const onTab: Listener[] = [];
	tabFar.addEventListener = ((_type: string, listener: Listener) => {
		onTab.push(listener);
	}) as MessagePort["addEventListener"];
	league.send("connect", undefined, tabFar);
	const event = { data: { college: "channel" }, ports: [offered] } as unknown;
	onTab.forEach((listener) => listener(event as MessageEvent));

	assert.isTrue(hasChannel());
	assert.strictEqual(accepted, 1);
	tab.close();
});

test("a season is played across a real channel between the two workers, with the same weeks", async () => {
	const played = vi.spyOn(season, "playNextWeek");
	const league = scope("");
	const compute = scope("college");
	listenForCollege(league.self, {});
	listenForCollege(compute.self, {});
	const [a, b] = channel();
	compute.send("message", { college: "serve" }, a);
	league.send("message", { college: "channel" }, b);
	await warmSeason(SEASON);
	await turns();
	await revealAll(SEASON);

	assert.deepStrictEqual(await revealed(), inline);
	assert.strictEqual(played.mock.calls.length, SEASON_WEEKS);
});

test("a reply is a plain message", () => {
	const reply: ComputeReply = { kind: "pong", id: 1 };
	assert.deepStrictEqual(structuredClone(reply), reply);
});
