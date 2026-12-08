import type { ReactNode } from "react";
import type { TeamNum } from "@fne/football";
import { trackFrame } from "../../../common/fieldTrack.ts";
import { copy } from "../../copy.ts";
import type { MatchState } from "../../util/matchCenter/index.ts";
import { TrackLayer, useTrackClock, type LiveSnap } from "./TrackLayer.tsx";
import {
	APRON,
	attacksRight,
	FIELD_YARDS,
	HEIGHT,
	WIDTH,
	xAt,
	YARD,
	yAt,
} from "./fieldGeometry.ts";

// Long enough to hold the pocket and the deep routes, with the whole width of the field
const VIEW_WIDTH = 80 * YARD;
// The camera looks a little ahead of the ball, toward where the offense is going
const LEAD = 8 * YARD;
const FIELD_WIDTH_YARDS = 53.3;

// Field yards run from midfield toward the offense's goal, and across toward its right
const projectFor =
	(t: TeamNum) =>
	(x: number, z: number): [number, number] => [
		xAt(t, x + FIELD_YARDS / 2),
		yAt(t, 0.5 + z / FIELD_WIDTH_YARDS),
	];

const viewBoxAt = (center: number) => {
	const left = Math.min(
		WIDTH + APRON - VIEW_WIDTH,
		Math.max(-APRON, center - VIEW_WIDTH / 2),
	);
	return `${left} ${-APRON} ${VIEW_WIDTH} ${HEIGHT + 2 * APRON}`;
};

const centerOf = (play: MatchState["current"], ball: number | undefined) => {
	if (!play) {
		return WIDTH / 2;
	}
	const ahead = (attacksRight(play.t) ? 1 : -1) * LEAD;
	return (ball ?? xAt(play.t, play.scrimmage)) + ahead;
};

type Props = {
	state: MatchState;
	live: LiveSnap | undefined;
	turf: ReactNode;
	markers: ReactNode;
	drawing: ReactNode;
};

const Played = ({
	live,
	index,
	offense,
}: {
	live: LiveSnap;
	index: number;
	offense: TeamNum;
}) => (
	<TrackLayer
		live={live}
		frame={trackFrame(live.track, index)}
		offense={offense}
		project={projectFor(offense)}
	/>
);

const ballAt = (live: LiveSnap, index: number, offense: TeamNum) =>
	projectFor(offense)(trackFrame(live.track, index).ball[0]!, 0)[0];

export const CloseUp = ({ state, live, turf, markers, drawing }: Props) => {
	const index = useTrackClock(live);
	const play = state.current;
	const ball = live && play ? ballAt(live, index, play.t) : undefined;
	return (
		<svg
			viewBox={viewBoxAt(centerOf(play, ball))}
			role="img"
			aria-label={copy.liveGame.field.label}
		>
			{turf}
			{live && play ? (
				<g>
					{markers}
					<Played live={live} index={index} offense={play.t} />
				</g>
			) : (
				drawing
			)}
		</svg>
	);
};
