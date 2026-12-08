type Event = { type: string };

type Detail = Event & {
	names?: string[];
	made?: boolean;
	touchback?: boolean;
	td?: boolean;
	yds?: number;
	scrimmage?: number;
};

// A kick as the play by play tells it. `scrimmage` is counted from the kicking team's own goal line
export type Kick = { scrimmage: number; kicker: string } & (
	| { type: "place"; made: boolean }
	| {
			type: "punt" | "kickoff";
			yds: number;
			touchback: boolean;
			returner: string | undefined;
			returnYds: number;
			td: boolean;
	  }
);

const named = (event: Detail | undefined) => event?.names?.[0] ?? "";

const placed = (play: readonly Detail[], scrimmage: number) => {
	const result = play.find(
		(e) => e.type === "extraPoint" || e.type === "fieldGoal",
	);
	return result
		? {
				type: "place" as const,
				scrimmage,
				kicker: named(result),
				made: !!result.made,
			}
		: undefined;
};

const returned = (back: Detail | undefined) => ({
	returner: back && named(back),
	returnYds: back?.yds ?? 0,
	td: !!back?.td,
});

const booted = (
	play: readonly Detail[],
	scrimmage: number,
): Kick | undefined => {
	const kicked = play.find((e) => e.type === "punt" || e.type === "kickoff");
	if (!kicked) {
		return undefined;
	}
	const type = kicked.type === "punt" ? "punt" : "kickoff";
	const back = play.find((e) => e.type === `${type}Return`);
	return {
		type,
		scrimmage,
		kicker: named(kicked),
		yds: kicked.yds ?? 0,
		touchback: !!kicked.touchback,
		...returned(back),
	};
};

// The kick of the play the playback is on, if that play was one that got its kick away
export const kickAt = (events: readonly Event[], processed: number) => {
	const start = events
		.slice(0, processed)
		.findLastIndex((e) => e.type === "clock");
	const snap = events[start] as Detail | undefined;
	if (!snap) {
		return undefined;
	}
	const next = events.findIndex((e, i) => i > start && e.type === "clock");
	const play = events.slice(start, next < 0 ? undefined : next) as Detail[];
	const scrimmage = snap.scrimmage ?? 0;
	const kick = placed(play, scrimmage) ?? booted(play, scrimmage);
	return kick && { start, snap, kick };
};
