import {
	COLLEGE_WORKER_NAME,
	type CollegeWireMessage,
} from "../../../../common/collegeWorker.ts";
import { type Channel, giveUp, hasChannel, setChannel } from "./ahead.ts";
import {
	type ComputeReply,
	type ComputeRequest,
	serveCompute,
} from "./compute.ts";

type Declined = { kind: "declined" };

type Listener = (event: MessageEvent) => void;

// The part of a worker's global scope this file uses
export type WorkerScope = {
	name?: string;
	addEventListener: (type: string, listener: Listener) => void;
	close?: () => void;
};

export type CollegeHooks = {
	// The league worker has a channel
	onChannel?: () => void;
	// It had one and gave it up
	onLost?: () => void;
};

const isWire = (data: unknown): data is CollegeWireMessage =>
	typeof data === "object" && data !== null && "college" in data;

// In the worker that plays ahead: answers what arrives on the port. A league worker that already has a channel declines this one, and the worker has nothing left to do.
export const serveOn = (port: MessagePort, onDeclined = () => {}) => {
	const serve = serveCompute((reply) => port.postMessage(reply));
	port.onmessage = ({ data }: MessageEvent<ComputeRequest | Declined>) => {
		if (data.kind === "declined") {
			port.close();
			onDeclined();
			return;
		}
		serve(data);
	};
};

const channelOn = (port: MessagePort): Channel => ({
	post: (request) => port.postMessage(request),
	close: () => port.close(),
});

// In the league worker: the port becomes its channel, unless it has one. Says whether it was taken.
export const acceptPort = (port: MessagePort, onLost?: () => void) => {
	if (hasChannel()) {
		port.postMessage({ kind: "declined" } satisfies Declined);
		port.close();
		return false;
	}
	const channel = channelOn(port);
	const receive = setChannel(channel, { onLost });
	port.onmessage = ({ data }: MessageEvent<ComputeReply>) => receive(data);
	// Where the browser says so, a tab that closed is noticed at once
	port.addEventListener("close", () => giveUp(channel, "its tab closed"));
	return true;
};

const handlerFor = (scope: WorkerScope, hooks: CollegeHooks) => {
	const plays = scope.name === COLLEGE_WORKER_NAME;
	return ({ data, ports }: MessageEvent) => {
		const port = ports[0];
		if (!isWire(data) || !port) {
			return;
		}
		if (data.college === "serve" && plays) {
			serveOn(port, () => scope.close?.());
		} else if (data.college === "channel" && !plays) {
			if (acceptPort(port, hooks.onLost)) {
				hooks.onChannel?.();
			}
		}
	};
};

// Both instances of the worker bundle call this once. A dedicated worker hears its page directly, and a shared worker hears each tab on the port of its connection.
export const listenForCollege = (scope: WorkerScope, hooks: CollegeHooks) => {
	const handle = handlerFor(scope, hooks);
	scope.addEventListener("message", handle);
	scope.addEventListener("connect", ({ ports }) => {
		ports[0]?.addEventListener("message", handle);
	});
};
