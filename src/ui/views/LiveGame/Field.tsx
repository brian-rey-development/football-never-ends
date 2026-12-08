import { signed } from "@fne/kernel";
import { FieldFrame, FieldLogo, KeyItem } from "@fne/ui";
import { memo } from "react";
import type { PassLocation, RunLane, TeamNum } from "@fne/football";
import type { MatchState, Play } from "../../util/matchCenter/index.ts";
import { defenseSpots, offenseSpots, type Spot } from "./formation.ts";
import { type TeamLabel } from "./format.ts";
import { copy } from "../../copy.ts";
import { TrackLayer, type LiveSnap } from "./TrackLayer.tsx";

const YARD = 10;
const ENDZONE = 10 * YARD;
const WIDTH = 120 * YARD;
const HEIGHT = 533;
const APRON = 26;
const MID = HEIGHT / 2;
const FIELD_YARDS = 100;
const FIELD_WIDTH_YARDS = 53.3;
const BACK_LINE = 9.5;
const HASH_TOP = 0.44;
const HASH_BOTTOM = 0.56;
const SIDELINE_TICK = 12;
const HASH_TICK = 8;
const NUMBER_INSET = 64;
const PLAYER_R = 11;
// The quarterback label sits behind him, away from the line where the play is drawn
const LABEL_SHIFT = 18;
const ARC_LIFT = 60;
const BALL_RX = 10;
const BALL_RY = 6.5;
const END_R = 7;
const TAG_OFFSET = 22;

const PASS_FRACTION: Record<PassLocation, number> = {
	left: 0.2,
	middle: 0.5,
	right: 0.8,
};
const LANE_FRACTION: Record<RunLane, number> = {
	leftEnd: 0.3,
	leftTackle: 0.41,
	leftGuard: 0.455,
	middle: 0.5,
	rightGuard: 0.545,
	rightTackle: 0.59,
	rightEnd: 0.7,
};

type Point = [number, number];
type FieldTeam = TeamLabel & { imgURL?: string };
type Teams = readonly [FieldTeam, FieldTeam];

// The away team defends the left end zone, as broadcasts draw it, so teams[1] attacks to the right
const attacksRight = (t: TeamNum) => t === 1;

const other = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

// Yards are measured from the offense's own goal line and may run into either end zone
const xAt = (t: TeamNum, yards: number) => {
	const clamped = Math.min(
		FIELD_YARDS + BACK_LINE,
		Math.max(-BACK_LINE, yards),
	);
	return attacksRight(t)
		? ENDZONE + clamped * YARD
		: WIDTH - ENDZONE - clamped * YARD;
};

const yAt = (t: TeamNum, fromLeft: number) =>
	(attacksRight(t) ? fromLeft : 1 - fromLeft) * HEIGHT;

const at = (play: Play, gained: number, fromLeft: number): Point => [
	xAt(play.t, play.scrimmage + gained),
	yAt(play.t, fromLeft),
];

const YardLines = () => (
	<g>
		{Array.from({ length: 21 }, (_, i) => (
			<line
				key={i}
				className={i === 0 || i === 20 ? "yard goal" : "yard"}
				x1={ENDZONE + i * 5 * YARD}
				x2={ENDZONE + i * 5 * YARD}
				y1={0}
				y2={HEIGHT}
			/>
		))}
	</g>
);

const TICK_ROWS: [number, number][] = [
	[0, SIDELINE_TICK],
	[HEIGHT - SIDELINE_TICK, HEIGHT],
	[HEIGHT * HASH_TOP - HASH_TICK, HEIGHT * HASH_TOP],
	[HEIGHT * HASH_BOTTOM, HEIGHT * HASH_BOTTOM + HASH_TICK],
];

const Hashes = () => (
	<path
		className="hash"
		d={Array.from({ length: 99 }, (_, i) => ENDZONE + (i + 1) * YARD)
			.filter((x) => (x - ENDZONE) % (5 * YARD) !== 0)
			.flatMap((x) => TICK_ROWS.map(([y1, y2]) => `M${x},${y1}V${y2}`))
			.join("")}
	/>
);

const NUMBERS = [10, 20, 30, 40, 50, 40, 30, 20, 10];
const ARROW_GAP = 30;
const ARROW_SIZE = 7;
const LOGO_SIZE = 116;
const BOUNDARY = 6;
const POST_HALF = 31;
const PYLON = 7;
const STRIPE_YARDS = 5;
const STRIPES = 20;

// Painted numbers face the sideline they sit on, so the far row reads upside down from the camera, as on a broadcast
const Number_ = ({ n, i, far }: { n: number; i: number; far: boolean }) => {
	const x = ENDZONE + (i + 1) * 10 * YARD;
	const y = far ? NUMBER_INSET : HEIGHT - NUMBER_INSET;
	const toward = i < 4 ? -1 : i > 4 ? 1 : 0;
	// Inside the flipped group the arrow is drawn mirrored, so it still points at the nearer goal line
	const ax = x + (far ? -toward : toward) * ARROW_GAP;
	return (
		<g transform={far ? `rotate(180 ${x} ${y})` : undefined}>
			<text x={x} y={y} textAnchor="middle" dominantBaseline="central">
				{n}
			</text>
			{toward === 0 ? null : (
				<path
					className="arrow"
					d={`M${ax + (far ? -toward : toward) * ARROW_SIZE},${y}l${(far ? toward : -toward) * ARROW_SIZE},${-ARROW_SIZE * 0.7}v${ARROW_SIZE * 1.4}Z`}
				/>
			)}
		</g>
	);
};

const Numbers = () => (
	<g className="num">
		{NUMBERS.flatMap((n, i) =>
			[true, false].map((far) => (
				<Number_ key={`${i}-${far}`} n={n} i={i} far={far} />
			)),
		)}
	</g>
);

const EndZone = ({
	x,
	team,
	t,
}: {
	x: number;
	team: TeamLabel;
	t: TeamNum;
}) => {
	const cx = x + ENDZONE / 2;
	return (
		<g className={`t${t}`}>
			<rect className="ez" x={x} y={0} width={ENDZONE} height={HEIGHT} />
			<text
				className="ez-label"
				x={cx}
				y={MID}
				textAnchor="middle"
				dominantBaseline="central"
				transform={`rotate(${x === 0 ? -90 : 90} ${cx} ${MID})`}
			>
				{team.name}
			</text>
		</g>
	);
};

const GoalPost = ({ x }: { x: number }) => (
	<line
		className="post"
		x1={x}
		x2={x}
		y1={MID - POST_HALF}
		y2={MID + POST_HALF}
	/>
);

const PYLON_SPOTS = [0, ENDZONE, WIDTH - ENDZONE, WIDTH].flatMap((x) =>
	[0, HEIGHT].map((y) => [x, y] as const),
);

const Stadium = ({ logo }: { logo: string | undefined }) => (
	<g>
		{Array.from({ length: STRIPES }, (_, i) => i)
			.filter((i) => i % 2 === 1)
			.map((i) => (
				<rect
					key={i}
					className="stripe"
					x={ENDZONE + i * STRIPE_YARDS * YARD}
					width={STRIPE_YARDS * YARD}
					height={HEIGHT}
				/>
			))}
		<rect
			className="grain"
			width={WIDTH}
			height={HEIGHT}
			filter="url(#mc-grass)"
		/>
		{logo ? (
			<FieldLogo
				href={logo}
				x={WIDTH / 2 - LOGO_SIZE / 2}
				y={MID - LOGO_SIZE / 2}
				size={LOGO_SIZE}
			/>
		) : null}
	</g>
);

const Turf = memo(({ teams }: { teams: Teams }) => (
	<g>
		<defs>
			<filter id="mc-grass" x="0" y="0" width="100%" height="100%">
				<feTurbulence
					type="fractalNoise"
					baseFrequency="0.9 0.35"
					numOctaves={2}
					seed={4}
				/>
				<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.09 0" />
			</filter>
		</defs>
		<rect
			className="apron"
			x={-APRON}
			y={-APRON}
			width={WIDTH + 2 * APRON}
			height={HEIGHT + 2 * APRON}
		/>
		<rect className="turf" width={WIDTH} height={HEIGHT} />
		<Stadium logo={teams[0].imgURL} />
		<EndZone x={0} team={teams[1]} t={1} />
		<EndZone x={WIDTH - ENDZONE} team={teams[0]} t={0} />
		<YardLines />
		<Hashes />
		<Numbers />
		<rect
			className="boundary"
			x={-BOUNDARY / 2}
			y={-BOUNDARY / 2}
			width={WIDTH + BOUNDARY}
			height={HEIGHT + BOUNDARY}
		/>
		<GoalPost x={-BOUNDARY} />
		<GoalPost x={WIDTH + BOUNDARY} />
		{PYLON_SPOTS.map(([x, y]) => (
			<rect
				key={`${x}-${y}`}
				className="pylon"
				x={x - PYLON / 2}
				y={y - PYLON / 2}
				width={PYLON}
				height={PYLON}
			/>
		))}
	</g>
));

const Markers = ({ play }: { play: Play }) => {
	const los = xAt(play.t, play.scrimmage);
	const target = play.scrimmage + play.toGo;
	const togo = target < FIELD_YARDS ? xAt(play.t, target) : undefined;
	return (
		<g>
			{togo === undefined ? null : (
				<rect
					className="zone"
					x={Math.min(los, togo)}
					width={Math.abs(togo - los)}
					height={HEIGHT}
				/>
			)}
			<line className="los" x1={los} x2={los} y1={0} y2={HEIGHT} />
			{togo === undefined ? null : (
				<line className="togo" x1={togo} x2={togo} y1={0} y2={HEIGHT} />
			)}
		</g>
	);
};

// Both sides use the offense's frame, so a corner lines up across from the receiver he covers
const fromPlay = (play: Play, spot: Spot): Point => [
	xAt(play.t, play.scrimmage + spot.dx),
	yAt(play.t, spot.y),
];

const Players = ({
	play,
	offense,
	defense,
	qbLabel,
}: {
	play: Play;
	offense: Spot[];
	defense: Spot[];
	qbLabel: string;
}) => (
	<g>
		<g className={`t${other(play.t)}`}>
			{defense.map((spot, i) => {
				const [cx, cy] = fromPlay(play, spot);
				return (
					<circle key={i} className="player def" cx={cx} cy={cy} r={PLAYER_R} />
				);
			})}
		</g>
		<g className={`t${play.t}`}>
			{offense.map((spot, i) => {
				const [cx, cy] = fromPlay(play, spot);
				return (
					<g key={i}>
						<circle className="player" cx={cx} cy={cy} r={PLAYER_R} />
						{spot.role === "qb" ? (
							<text
								className="player-label"
								x={cx + (attacksRight(play.t) ? -1 : 1) * LABEL_SHIFT}
								y={cy}
								dy="0.35em"
								textAnchor={attacksRight(play.t) ? "end" : "start"}
							>
								{qbLabel}
							</text>
						) : null}
					</g>
				);
			})}
		</g>
	</g>
);

const arc = ([x0, y0]: Point, [x1, y1]: Point) =>
	`M${x0},${y0} Q${(x0 + x1) / 2},${Math.min(y0, y1) - ARC_LIFT} ${x1},${y1}`;

const line = (...points: Point[]) =>
	points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join("");

// The targeted receiver is the one lined up closest to the side the ball went
const targetSpot = (offense: readonly Spot[], fromLeft: number) =>
	offense
		.filter((s) => s.role === "wr" || s.role === "te")
		.reduce<Spot | undefined>(
			(best, s) =>
				!best || Math.abs(s.y - fromLeft) < Math.abs(best.y - fromLeft)
					? s
					: best,
			undefined,
		);

const PassTrail = ({ play, offense }: { play: Play; offense: Spot[] }) => {
	const pass = play.pass!;
	const side = PASS_FRACTION[pass.loc ?? "middle"];
	const qb = offense.find((s) => s.role === "qb");
	const catchAt = at(play, pass.airYds ?? play.yards, side);
	const receiver = targetSpot(offense, side);
	const start = receiver ? fromPlay(play, receiver) : undefined;
	return (
		<g>
			{start ? (
				<path
					className="route"
					d={line(start, [catchAt[0], start[1]], catchAt)}
				/>
			) : null}
			<path
				className="trail air"
				d={arc(qb ? fromPlay(play, qb) : at(play, 0, 0.5), catchAt)}
			/>
			{pass.complete ? (
				<path className="trail" d={line(catchAt, at(play, play.yards, side))} />
			) : null}
		</g>
	);
};

const RunTrail = ({ play }: { play: Play }) => {
	const lane = LANE_FRACTION[play.run?.lane ?? "middle"];
	return (
		<path
			className={play.yards < 0 ? "trail loss" : "trail"}
			d={line(at(play, -5, 0.5), at(play, 0, lane), at(play, play.yards, lane))}
		/>
	);
};

const endPoint = (play: Play): Point => {
	if (play.kind === "pass" && play.pass) {
		const side = PASS_FRACTION[play.pass.loc ?? "middle"];
		return play.pass.complete
			? at(play, play.yards, side)
			: at(play, play.pass.airYds ?? 0, side);
	}
	if (play.kind === "run") {
		return at(play, play.yards, LANE_FRACTION[play.run?.lane ?? "middle"]);
	}
	return at(play, play.yards, 0.5);
};

const hasPath = (play: Play) =>
	(play.kind === "pass" && play.pass !== undefined) ||
	play.kind === "run" ||
	play.kind === "sack";

const tagText = (play: Play) => {
	if (play.touchdown) {
		return copy.liveGame.field.touchdownTag;
	}
	if (play.pass?.intercepted) {
		return copy.liveGame.field.interceptionTag;
	}
	return play.pass && !play.pass.complete
		? copy.liveGame.field.incompleteTag
		: signed(play.yards, 0);
};

const CurrentTrail = ({ play, offense }: { play: Play; offense: Spot[] }) => {
	if (!hasPath(play)) {
		return null;
	}
	const [x, y] = endPoint(play);
	const lost = play.turnover || play.kind === "sack" || play.yards < 0;
	return (
		<g className={`t${play.t}`}>
			{play.kind === "pass" ? (
				<PassTrail play={play} offense={offense} />
			) : null}
			{play.kind === "run" ? <RunTrail play={play} /> : null}
			{play.kind === "sack" ? (
				<path className="trail loss" d={line(at(play, -5, 0.5), [x, y])} />
			) : null}
			<circle className={lost ? "end lost" : "end"} cx={x} cy={y} r={END_R} />
			<text className="tag" x={x} y={y - TAG_OFFSET} textAnchor="middle">
				{tagText(play)}
			</text>
		</g>
	);
};

// Personnel is only logged once the ball is snapped, so before that the offense shows its last grouping
const groupingOf = (state: MatchState, play: Play) => {
	const last = state.plays.findLast(
		(p) => p.t === play.t && p.personnel !== undefined,
	);
	return {
		offense: offenseSpots(play.personnel ?? last?.personnel),
		defense: defenseSpots(play.defense ?? last?.defense),
	};
};

const Snap = ({
	state,
	play,
	qbLabels,
}: {
	state: MatchState;
	play: Play;
	qbLabels: readonly [string, string];
}) => {
	const { offense, defense } = groupingOf(state, play);
	const ball = hasPath(play) ? endPoint(play) : at(play, 0, 0.5);
	return (
		<g>
			<Markers play={play} />
			<Players
				play={play}
				offense={offense}
				defense={defense}
				qbLabel={qbLabels[play.t]}
			/>
			<CurrentTrail play={play} offense={offense} />
			<ellipse
				className="ball"
				cx={ball[0]}
				cy={ball[1]}
				rx={BALL_RX}
				ry={BALL_RY}
			/>
		</g>
	);
};

const isScrimmageSnap = (play: Play | undefined): play is Play =>
	play !== undefined && play.kind !== "kickoff";

// Field yards run from midfield toward the offense's goal, and across toward its right
const projectFor =
	(t: TeamNum) =>
	(x: number, z: number): Point => [
		xAt(t, x + FIELD_YARDS / 2),
		yAt(t, 0.5 + z / FIELD_WIDTH_YARDS),
	];

// A field game shows the snap as it was played, and everything else the drawing of what was booked
const Play_ = ({
	state,
	qbLabels,
	live,
}: {
	state: MatchState;
	qbLabels: readonly [string, string];
	live: LiveSnap | undefined;
}) => {
	const play = state.current;
	if (live && play) {
		return (
			<g>
				<Markers play={play} />
				<TrackLayer
					key={live.index}
					live={live}
					offense={play.t}
					project={projectFor(play.t)}
				/>
			</g>
		);
	}
	return isScrimmageSnap(play) ? (
		<Snap state={state} play={play} qbLabels={qbLabels} />
	) : null;
};

export const Field = ({
	state,
	teams,
	qbLabels,
	live,
}: {
	state: MatchState;
	teams: Teams;
	qbLabels: readonly [string, string];
	live?: LiveSnap;
}) => (
	<FieldFrame
		legend={
			<>
				<KeyItem kind="dot" color="var(--ink-2)">
					{copy.liveGame.field.key.offense}
				</KeyItem>
				<KeyItem kind="ring">{copy.liveGame.field.key.defense}</KeyItem>
				<KeyItem kind="dot" color="var(--mc-los)">
					{copy.liveGame.field.key.lineOfScrimmage}
				</KeyItem>
				<KeyItem kind="dot" color="var(--mc-marker)">
					{copy.liveGame.field.key.firstDown}
				</KeyItem>
				<KeyItem kind="dotted">{copy.liveGame.field.key.route}</KeyItem>
				<KeyItem kind="line" color="var(--mc-marker)">
					{copy.liveGame.field.key.pass}
				</KeyItem>
				<KeyItem kind="line" color="var(--ink-2)">
					{copy.liveGame.field.key.ballCarrier}
				</KeyItem>
			</>
		}
	>
		<svg
			viewBox={`${-APRON} ${-APRON} ${WIDTH + 2 * APRON} ${HEIGHT + 2 * APRON}`}
			role="img"
			aria-label={copy.liveGame.field.label}
		>
			<Turf teams={teams} />
			<Play_ state={state} qbLabels={qbLabels} live={live} />
		</svg>
	</FieldFrame>
);
