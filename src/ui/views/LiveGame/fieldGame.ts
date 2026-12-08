import {
	trackIndexAt,
	trackMs,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import type { SheetPoint } from "../../../common/liveCall.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import { kickAt } from "./kicks/kick.ts";
import { kickMen } from "./kicks/men.ts";
import { kickMotion } from "./kicks/motion.ts";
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

// Drawn once per kick, so a redraw does not restart it
const kicks = new WeakMap<object, FieldTrack>();

const kickSnap = (events: Events, processed: number, teams: Teams) => {
	const found = kickAt(events, processed);
	if (!found) {
		return undefined;
	}
	const { snap, kick, start } = found;
	const offense = (snap as { t?: number }).t === 1 ? 1 : 0;
	const track = kicks.get(snap) ?? {
		...kickMen(kick, teams, offense),
		...kickMotion(kick),
	};
	kicks.set(snap, track);
	// Counted below zero, where no track from the field is
	const reach = kick.type === "place" ? ("place" as const) : ("deep" as const);
	return { index: -start - 1, track, kick: reach };
};

const fieldSnap = (
	tracks: readonly FieldTrack[],
	events: Events,
	processed: number,
) => {
	const index = trackIndexAt(events, processed);
	const track = index === undefined ? undefined : tracks[index];
	return index === undefined || !track
		? undefined
		: { index, track, kick: undefined };
};

export const liveSnapAt = (
	field: FieldGame | undefined,
	events: Events,
	processed: number,
	teams: Teams,
): LiveSnap | undefined => {
	if (!field) {
		return undefined;
	}
	const { tracks, paused, pace } = field;
	const snap =
		fieldSnap(tracks, events, processed) ?? kickSnap(events, processed, teams);
	return snap && { ...snap, paused, pace, jerseys: jerseys(teams) };
};

// What the playback has to wait for at a step, which a kick's movement alone says
const reached = (
	tracks: readonly FieldTrack[],
	events: Events,
	processed: number,
) => {
	const snap = fieldSnap(tracks, events, processed);
	if (snap) {
		return { index: snap.index, track: () => snap.track };
	}
	const found = kickAt(events, processed);
	return (
		found && {
			index: -found.start - 1,
			track: () => ({ offense: [], defense: [], ...kickMotion(found.kick) }),
		}
	);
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
	const now = reached(tracks, events, after);
	return now && now.index !== reached(tracks, events, before)?.index
		? now.track()
		: undefined;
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
