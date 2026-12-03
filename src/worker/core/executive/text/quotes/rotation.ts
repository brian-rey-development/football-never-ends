import type { QuoteFrame } from "./frames/schema.ts";

const groupKey = (frame: QuoteFrame) =>
	`${frame.intent}|${frame.candid}|${frame.tone ?? ""}|${frame.part}`;

const groupsOf = (frames: readonly QuoteFrame[]) => {
	const groups = new Map<string, QuoteFrame[]>();
	for (const frame of frames) {
		const key = groupKey(frame);
		groups.set(key, [...(groups.get(key) ?? []), frame]);
	}
	return groups;
};

export const MIN_REPEAT_QUOTES = 100;

// League rotation: a frame comes back only after 100 league quotes and after
// half of the frames that could stand in its place have been said since, so
// a reader scrolling a season of news never meets it twice on one screen.
// When a small pool is used up, its whole intent sits out and another one
// speaks, which beats repeating a line.
export const inRotation = (
	eligible: readonly QuoteFrame[],
	lastOrder: (id: string) => number | undefined,
	quotesSoFar: number,
): QuoteFrame[] => {
	const groups = groupsOf(eligible);
	return eligible.filter((frame) => {
		const last = lastOrder(frame.id);
		if (last === undefined) {
			return true;
		}
		if (quotesSoFar - last < MIN_REPEAT_QUOTES) {
			return false;
		}
		const peers = groups.get(groupKey(frame))!.filter((f) => f !== frame);
		const since = peers.filter((peer) => (lastOrder(peer.id) ?? -1) > last);
		return since.length >= Math.ceil(peers.length / 2);
	});
};
