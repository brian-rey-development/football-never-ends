import { trackIndexAt, type FieldTrack } from "../../../common/fieldTrack.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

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
