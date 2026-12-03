import { pct } from "@fne/kernel";
import { useState, type MouseEvent } from "react";
import type { TeamNum } from "@fne/football";
import { ChartTooltip, Frame, RefLine, YGrid, type ChartTip } from "@fne/ui";
import { linear } from "@fne/ui";
import type {
	MatchState,
	Play,
	WinPoint,
} from "../../util/matchCenter/index.ts";
import { periodLabel, playText, wpDelta, type TeamLabel } from "./format.ts";
import { layoutMoments } from "./momentLayout.ts";
import { copy, fill } from "../../copy.ts";

const HEIGHT = 250;
const MARGIN = { top: 26, right: 12, bottom: 30, left: 46 };
const MOMENTS = 3;
const MOMENT_R = 5.5;
const SECONDS_PER_MINUTE = 60;
const HALF = 0.5;
const TICKS = [0, HALF, 1];
const AXIS_GAP = 20;

type Teams = readonly [TeamLabel, TeamLabel];

const wpFor = (point: WinPoint, focus: TeamNum) =>
	focus === 0 ? point.wp : 1 - point.wp;

const stepPath = (
	pts: readonly WinPoint[],
	x: (v: number) => number,
	y: (v: number) => number,
	focus: TeamNum,
) =>
	pts
		.map((p, i) => {
			const [px, py] = [x(p.elapsed), y(wpFor(p, focus))];
			return i === 0 ? `M${px},${py}` : `H${px}V${py}`;
		})
		.join("");

const beneficiary = (play: Play): TeamNum => ((play.wpa ?? 0) > 0 ? 0 : 1);

const momentLabel = (play: Play, teams: Teams) => {
	const team = teams[beneficiary(play)].abbrev;
	if (play.touchdown) {
		return fill(copy.liveGame.winChart.moments.touchdown, {
			team: teams[play.t].abbrev,
		});
	}
	if (play.turnover) {
		return play.pass?.intercepted
			? fill(copy.liveGame.winChart.moments.interception, { team })
			: fill(copy.liveGame.winChart.moments.fumbleRecovery, { team });
	}
	if (
		play.down === 4 &&
		!play.firstDown &&
		(play.kind === "pass" || play.kind === "run" || play.kind === "sack")
	) {
		return fill(copy.liveGame.winChart.moments.fourthDownStop, { team });
	}
	if (play.pass && !play.pass.complete) {
		return fill(copy.liveGame.winChart.moments.incomplete, {
			team: teams[play.t].abbrev,
		});
	}
	if (play.kind === "fieldGoal") {
		return play.points[play.t] > 0
			? fill(copy.liveGame.winChart.moments.fieldGoal, {
					team: teams[play.t].abbrev,
				})
			: copy.liveGame.winChart.moments.missedFieldGoal;
	}
	return play.kind === "sack"
		? fill(copy.liveGame.winChart.moments.sack, { team: teams[play.t].abbrev })
		: fill(copy.liveGame.winChart.moments.yards, {
				team: teams[play.t].abbrev,
				n: play.yards,
			});
};

const keyMoments = (plays: readonly Play[]) =>
	plays
		.filter((p) => p.wpa !== undefined && p.kind !== "conversion")
		.toSorted((a, b) => Math.abs(b.wpa!) - Math.abs(a.wpa!))
		.slice(0, MOMENTS);

const after = (series: readonly WinPoint[], play: Play) => {
	const i = series.findIndex((p) => p.playId === play.id);
	return series[i + 1] ?? series[i]!;
};

const placeMoments = (
	moments: readonly Play[],
	state: MatchState,
	teams: Teams,
	{ x, y, width, height }: Scales & { width: number; height: number },
	focus: TeamNum,
) => {
	const curve = state.winSeries.map((p) => ({
		x: x(p.elapsed),
		y: y(wpFor(p, focus)),
	}));
	const inputs = moments.map((play) => {
		const point = after(state.winSeries, play);
		return {
			marker: { x: x(point.elapsed), y: y(wpFor(point, focus)) },
			text: momentLabel(play, teams),
		};
	});
	const labels = layoutMoments(inputs, curve, {
		top: -MARGIN.top,
		width,
		height,
	});
	return inputs.map((input, i) => ({
		...input,
		play: moments[i]!,
		label: labels[i],
	}));
};

const nearest = (series: readonly WinPoint[], elapsed: number) =>
	series.reduce((best, p) =>
		Math.abs(p.elapsed - elapsed) < Math.abs(best.elapsed - elapsed) ? p : best,
	);

const quarterMarks = (
	numPeriods: number,
	quarterLength: number,
	gameSeconds: number,
) => {
	const length = quarterLength * SECONDS_PER_MINUTE;
	const count = Math.ceil(gameSeconds / length - 1e-6);
	return Array.from({ length: Math.max(count, numPeriods) }, (_, i) => ({
		start: i * length,
		mid: (i + HALF) * length,
		label: periodLabel(i + 1, numPeriods),
	}));
};

type Scales = { x: (v: number) => number; y: (v: number) => number };

const Axes = ({
	x,
	y,
	width,
	height,
	numPeriods,
	quarterLength,
	gameSeconds,
}: Scales & {
	width: number;
	height: number;
	numPeriods: number;
	quarterLength: number;
	gameSeconds: number;
}) => (
	<g>
		<YGrid values={TICKS} y={y} width={width} format={(v) => pct(v)} />
		<RefLine y1={y(HALF)} x2={width} />
		{quarterMarks(numPeriods, quarterLength, gameSeconds).map((q) => (
			<g key={q.label}>
				{q.start > 0 ? (
					<line
						className="ds-gridline"
						x1={x(q.start)}
						x2={x(q.start)}
						y2={height}
					/>
				) : null}
				<text
					className="ds-tick"
					x={x(q.mid)}
					y={height + AXIS_GAP}
					textAnchor="middle"
				>
					{q.label}
				</text>
			</g>
		))}
	</g>
);

const Moments = ({
	state,
	teams,
	focus,
	...frame
}: Scales & {
	state: MatchState;
	teams: Teams;
	focus: TeamNum;
	width: number;
	height: number;
}) => (
	<g>
		{placeMoments(keyMoments(state.plays), state, teams, frame, focus).map(
			({ play, marker, text, label }) => (
				<g key={play.id} className={`moment t${beneficiary(play)}`}>
					{label?.leader ? (
						<line
							className="leader"
							x1={marker.x}
							x2={marker.x}
							y1={label.leader[0]}
							y2={label.leader[1]}
						/>
					) : null}
					<circle cx={marker.x} cy={marker.y} r={MOMENT_R} />
					{label ? (
						<text x={label.x} y={label.baseline} textAnchor={label.anchor}>
							{text}
						</text>
					) : null}
				</g>
			),
		)}
	</g>
);

type Props = {
	state: MatchState;
	teams: Teams;
	focus: TeamNum;
	numPeriods: number;
	quarterLength: number;
};

const useHover = (state: MatchState, teams: Teams, focus: TeamNum) => {
	const [tip, setTip] = useState<ChartTip | undefined>();
	const byId = new Map(state.plays.map((p) => [p.id, p]));
	const onMove =
		({ x, y }: Scales) =>
		(event: MouseEvent<SVGRectElement>) => {
			const box = event.currentTarget.getBoundingClientRect();
			const at = ((event.clientX - box.left) / box.width) * state.gameSeconds;
			const point = nearest(state.winSeries, at);
			const play =
				point.playId === undefined ? undefined : byId.get(point.playId);
			setTip({
				left: MARGIN.left + x(point.elapsed),
				top: MARGIN.top + y(wpFor(point, focus)),
				content: (
					<>
						<b>{play ? playText(play) : copy.liveGame.matchCenter.final}</b>
						{teams[focus].abbrev} {pct(wpFor(point, focus))}
					</>
				),
			});
		};
	return { tip, onMove, clear: () => setTip(undefined) };
};

export const WinChart = ({
	state,
	teams,
	focus,
	numPeriods,
	quarterLength,
}: Props) => {
	const { tip, onMove, clear } = useHover(state, teams, focus);
	const series = state.winSeries;
	return (
		<Frame
			height={HEIGHT}
			margin={MARGIN}
			label={fill(copy.liveGame.winChart.label, { team: teams[focus].abbrev })}
			overlay={<ChartTooltip tip={tip} />}
		>
			{({ inner }) => {
				const x = linear([0, state.gameSeconds], [0, inner.width]);
				const y = linear([0, 1], [inner.height, 0]);
				const path = stepPath(series, x, y, focus);
				const area = `${path}V${y(HALF)}H${x(series[0]!.elapsed)}Z`;
				return (
					<g className={`mc-wp t${focus}`}>
						<Axes
							x={x}
							y={y}
							width={inner.width}
							height={inner.height}
							numPeriods={numPeriods}
							quarterLength={quarterLength}
							gameSeconds={state.gameSeconds}
						/>
						<path className="area" d={area} />
						<path className="line" d={path} />
						<Moments
							state={state}
							teams={teams}
							focus={focus}
							x={x}
							y={y}
							width={inner.width}
							height={inner.height}
						/>
						<rect
							width={inner.width}
							height={inner.height}
							fill="transparent"
							onMouseMove={onMove({ x, y })}
							onMouseLeave={clear}
						/>
					</g>
				);
			}}
		</Frame>
	);
};

// The change is measured from halftime once the second half starts, and from kickoff before that
export const winTrend = (
	state: MatchState,
	focus: TeamNum,
	halfSeconds: number,
) => {
	const series = state.winSeries;
	const now = series.at(-1);
	if (!now) {
		return undefined;
	}
	const secondHalf = now.elapsed > halfSeconds;
	const base = secondHalf
		? (series.findLast((p) => p.elapsed <= halfSeconds) ?? series[0]!)
		: series[0]!;
	return {
		now: wpFor(now, focus),
		delta: wpFor(now, focus) - wpFor(base, focus),
		since: secondHalf
			? copy.liveGame.winChart.sinceHalftime
			: copy.liveGame.winChart.sinceKickoff,
	};
};

export const BiggestSwing = ({
	state,
	teams,
	numPeriods,
}: {
	state: MatchState;
	teams: Teams;
	numPeriods: number;
}) => {
	const play = keyMoments(state.plays)[0];
	if (!play) {
		return null;
	}
	const team = beneficiary(play);
	return (
		<div className="mc-wp-swing">
			<div>
				<b>{copy.liveGame.winChart.biggestSwing}</b>
				<small>
					{periodLabel(play.quarter, numPeriods)} · {teams[play.t].abbrev}{" "}
					{playText(play)}
				</small>
			</div>
			<b className={`t${team} mc-team-ink`}>
				{teams[team].abbrev} {wpDelta(Math.abs(play.wpa!))}
			</b>
		</div>
	);
};
