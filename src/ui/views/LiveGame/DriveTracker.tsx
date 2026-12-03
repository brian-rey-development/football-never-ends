import { clamp } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import type { TeamNum } from "@fne/football";
import type { Drive, Play } from "../../util/matchCenter/index.ts";
import { duration, type TeamLabel } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const END_ZONE = 7;
const FIELD = 100 - 2 * END_ZONE;
const YARDS = 100;
const TICK_YARDS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
const MIDFIELD = 50;

// Same orientation as the field drawing, where the away team defends the left end zone
const xPct = (t: TeamNum, yards: number) => {
	const clamped = clamp(yards, 0, YARDS);
	const along = (clamped / YARDS) * FIELD;
	return t === 1 ? END_ZONE + along : 100 - END_ZONE - along;
};

const yardLabel = (yards: number) => (yards > MIDFIELD ? YARDS - yards : yards);

const hasFirstDownLine = (play: Play) =>
	play.kind !== "kickoff" &&
	play.kind !== "conversion" &&
	play.down > 0 &&
	play.scrimmage + play.toGo < YARDS;

const DriveBar = ({
	play,
	drive,
}: {
	play: Play;
	drive: Drive | undefined;
}) => {
	if (!drive || drive.t !== play.t) {
		return null;
	}
	const [a, b] = [xPct(play.t, drive.start), xPct(play.t, play.scrimmage)];
	return (
		<u
			className={`drive t${play.t}`}
			style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(a - b)}%` }}
		/>
	);
};

const Markers = ({ play }: { play: Play }) => (
	<>
		{hasFirstDownLine(play) ? (
			<b
				className="fd"
				style={{ left: `${xPct(play.t, play.scrimmage + play.toGo)}%` }}
			/>
		) : null}
		<i
			className={`ball t${play.t}`}
			style={{ left: `${xPct(play.t, play.scrimmage)}%` }}
		/>
	</>
);

export const DriveTracker = ({
	play,
	drive,
}: {
	play: Play;
	drive: Drive | undefined;
}) => (
	<div className="mc-trk" aria-hidden>
		<div className="bar">
			<span className="ez t1" />
			<span className="ez t0" />
			{TICK_YARDS.map((y) => (
				<s
					key={y}
					className={y === MIDFIELD ? "mid" : undefined}
					style={{ left: `${xPct(1, y)}%` }}
				/>
			))}
			<DriveBar play={play} drive={drive} />
			<Markers play={play} />
		</div>
		<div className="nums">
			{TICK_YARDS.map((y) => (
				<span key={y} style={{ left: `${xPct(1, y)}%` }}>
					{yardLabel(y)}
				</span>
			))}
		</div>
	</div>
);

export const driveText = (
	drive: Drive,
	teams: readonly [TeamLabel, TeamLabel],
) =>
	fill(copy.liveGame.play.driveLine, {
		team: teams[drive.t].abbrev,
		plays: countText(drive.plays, copy.gameShared.units.play),
		yards: drive.yards,
		duration: duration(drive.seconds),
	});
