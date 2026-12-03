import type { CollegeWeek } from "@fne/college";
import { breathe } from "./runs.ts";
import { playNextWeek, resumeSeason, type SeasonInput } from "./season.ts";
import { decodeWeek, encodeWeek } from "@fne/college";

// What the league worker asks of the worker that plays college games ahead of the pro calendar. Every message carries the id of the request it belongs to.
export type OpenRequest = {
	kind: "open";
	id: number;
	input: SeasonInput;
	// The weeks already played, which are folded in and not played again
	played: CollegeWeek[];
	// The last week to play
	through: number;
};

export type ComputeRequest =
	| { kind: "ping"; id: number }
	| OpenRequest
	| { kind: "cancel"; id: number };

export type ComputeReply =
	| { kind: "pong"; id: number }
	| { kind: "week"; id: number; record: CollegeWeek }
	| { kind: "done"; id: number }
	| { kind: "failed"; id: number; message: string };

export type Post<T> = (message: T) => void;

const messageOf = (error: unknown) =>
	error instanceof Error ? error.message : String(error);

// The worker side. One season is played at a time, a week after another with a pause between them, so a cancel or a newer season is seen before the next week starts.
export const serveCompute = (reply: Post<ComputeReply>) => {
	let serving: number | undefined;

	const play = async ({ id, input, played, through }: OpenRequest) => {
		const state = resumeSeason(input, played.map(decodeWeek));
		while (serving === id && state.nextWeek <= through) {
			const record = encodeWeek(input.season, playNextWeek(state));
			reply({ kind: "week", id, record });
			await breathe();
		}
		if (serving === id) {
			serving = undefined;
			reply({ kind: "done", id });
		}
	};

	const open = async (request: OpenRequest) => {
		serving = request.id;
		try {
			await play(request);
		} catch (error) {
			serving = serving === request.id ? undefined : serving;
			reply({ kind: "failed", id: request.id, message: messageOf(error) });
		}
	};

	return (request: ComputeRequest) => {
		if (request.kind === "ping") {
			reply({ kind: "pong", id: request.id });
		} else if (request.kind === "cancel") {
			serving = serving === request.id ? undefined : serving;
		} else {
			void open(request);
		}
	};
};
