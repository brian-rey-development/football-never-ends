import {
	trackIndexAt,
	trackMs,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import type { SheetPoint } from "../../../common/liveCall.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

// What the teams take to leave the huddle and stand set before each snap
export const LINE_UP_MS = 2600;

export const snapMs = (track: FieldTrack) => LINE_UP_MS + trackMs(track);

export type FieldGame = {
	tracks: readonly FieldTrack[];
	paused: boolean;
	pace: number;
};

type Teams = readonly { players: readonly Record<string, unknown>[] }[];

type Events = readonly { type: string }[];

const jerseys = (teams: Teams) =>
	new Map(
		teams.flatMap((t) =>
			t.players.map((p) => [p.pid as number, String(p.jerseyNumber ?? "")]),
		),
	);

export const liveSnapAt = (
	field: FieldGame | undefined,
	events: Events,
	processed: number,
	teams: Teams,
): LiveSnap | undefined => {
	const index = field && trackIndexAt(events, processed);
	const track = index === undefined ? undefined : field?.tracks[index];
	if (!field || index === undefined || !track) {
		return undefined;
	}
	const { paused, pace } = field;
	return { index, track, paused, pace, jerseys: jerseys(teams) };
};

// The track of a play the last step of playback has just brought to its snap
export const snapStarted = (
	tracks: readonly FieldTrack[] | undefined,
	events: Events | undefined,
	{ before, after }: { before: number; after: number },
) => {
	if (!tracks || !events) {
		return undefined;
	}
	const index = trackIndexAt(events, after);
	return index === undefined || index === trackIndexAt(events, before)
		? undefined
		: tracks[index];
};

export type NextSnap = Pick<
	SheetPoint,
	"o" | "down" | "toGo" | "scrimmage" | "try"
> &
	Partial<Pick<SheetPoint, "side">>;

// While a coached game waits, the board shows the snap about to be called and not the one just played
export const boardPlay = (current: Play | undefined, next?: NextSnap) => {
	if (!current || !next || next.try) {
		return current;
	}
	const { o: t, down, toGo, scrimmage } = next;
	return { ...current, kind: "other" as const, t, down, toGo, scrimmage };
};
