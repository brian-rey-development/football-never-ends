import { Text } from "../text/Text.tsx";
import { uiStrings } from "../host.ts";
import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { TeamMark, type MarkTeam } from "./TeamMark.tsx";

export type BracketTeam = {
	key: string | number;
	team?: MarkTeam;
	seed?: number;
	name: ReactNode;
	short?: string;
	title?: string;
	href?: string;
	score?: ReactNode;
	outcome?: "won" | "lost";
	subject?: boolean;
};

export type BracketSeries = {
	key: string;
	teams: [BracketTeam | undefined, BracketTeam | undefined];
	missing?: string;
};

export type BracketRound = {
	key: string;
	label: string;
	note?: string;
	series: BracketSeries[];
};

export type BracketLayout = "mirrored" | "forward";

type Side = "left" | "right" | "final";

// Literal class names, because the production CSS purge keeps only selectors it finds spelled out in the bundle
const OUTCOME_CLASS = {
	won: "ds-bracket-won",
	lost: "ds-bracket-lost",
} as const;
const SIDE_CLASS = {
	left: "ds-bracket-left",
	right: "ds-bracket-right",
	final: "ds-bracket-final",
} as const;
const PAIR_CLASS = {
	top: "ds-bracket-pair-top",
	bottom: "ds-bracket-pair-bottom",
	none: "ds-bracket-pair-none",
} as const;

type Placement = {
	series: BracketSeries;
	side: Side;
	column: number;
	row: number;
	span: number;
	pair: "top" | "bottom" | "none";
	hasPrev: boolean;
	hasNext: boolean;
};

const TeamRow = ({
	team,
	missing,
}: {
	team: BracketTeam | undefined;
	missing: string | undefined;
}) => {
	if (!team) {
		return (
			<div className="ds-bracket-team ds-bracket-missing">{missing ?? ""}</div>
		);
	}
	const label = team.short ? (
		<>
			<span className="ds-bracket-full">{team.name}</span>
			<span className="ds-bracket-short">{team.short}</span>
		</>
	) : (
		team.name
	);
	return (
		<div
			className={clsx(
				"ds-bracket-team",
				team.outcome && OUTCOME_CLASS[team.outcome],
				team.subject && "ds-bracket-subject",
			)}
			title={team.title}
		>
			<span className="ds-bracket-seed">{team.seed}</span>
			{team.team ? <TeamMark team={team.team} size="sm" /> : <span />}
			<span className="ds-bracket-name">
				{team.href ? <a href={team.href}>{label}</a> : label}
			</span>
			<span className="ds-bracket-score">{team.score}</span>
		</div>
	);
};

type SeriesCardProps = {
	series: BracketSeries;
	champion?: ReactNode;
};

// The champion hangs under the final card, out of the flow, so the card stays centred on the lines that reach it
const SeriesCard = ({ series, champion }: SeriesCardProps) => {
	const [first, second] = series.teams;
	const pending = !first && !second;
	return (
		<div className={clsx("ds-bracket-series", pending && "ds-bracket-pending")}>
			<TeamRow team={first} missing={pending ? undefined : series.missing} />
			<TeamRow team={second} missing={pending ? undefined : series.missing} />
			{champion ? (
				<div className="ds-bracket-champion">
					<Text tone="sub">{uiStrings().bracket.champion}</Text>
					{champion}
				</div>
			) : null}
		</div>
	);
};

const half = (series: BracketSeries[]) => Math.ceil(series.length / 2);

// A card joins its neighbour into one bracket shape, unless it is the only card on its side of the round
const pairOf = (k: number, count: number): Placement["pair"] =>
	count < 2 ? "none" : k % 2 === 0 ? "top" : "bottom";

const finalPlacement = (rounds: BracketRound[]): Placement[] => {
	const last = rounds.length - 1;
	const series = rounds[last]!.series[0];
	if (!series) {
		return [];
	}
	return [
		{
			series,
			side: "final",
			column: last + 1,
			row: 1,
			span: Math.max(1, half(rounds[0]!.series)),
			pair: "none",
			hasPrev: true,
			hasNext: false,
		},
	];
};

const sidePlacement = (
	series: BracketSeries,
	i: number,
	round: BracketRound,
	r: number,
	last: number,
): Placement => {
	const size = half(round.series);
	const left = i < size;
	const k = left ? i : i - size;
	return {
		series,
		side: left ? "left" : "right",
		column: left ? r + 1 : 2 * last + 1 - r,
		row: k * 2 ** r + 1,
		span: 2 ** r,
		pair: pairOf(k, size),
		hasPrev: r > 0,
		hasNext: true,
	};
};

// A mirrored bracket runs the first half of each round in from the left and the second half in from the right, so the final sits in the middle column
const mirroredPlacements = (rounds: BracketRound[]): Placement[] => {
	const last = rounds.length - 1;
	const sides = rounds
		.slice(0, last)
		.flatMap((round, r) =>
			round.series.map((series, i) => sidePlacement(series, i, round, r, last)),
		);
	return [...sides, ...finalPlacement(rounds)];
};

const forwardPlacements = (rounds: BracketRound[]): Placement[] =>
	rounds.flatMap((round, r) =>
		round.series.map((series, k): Placement => ({
			series,
			side: "left",
			column: r + 1,
			row: k * 2 ** r + 1,
			span: 2 ** r,
			pair: pairOf(k, round.series.length),
			hasPrev: r > 0,
			hasNext: r < rounds.length - 1,
		})),
	);

const columnLabels = (rounds: BracketRound[], layout: BracketLayout) =>
	layout === "forward" || rounds.length < 2
		? rounds
		: [...rounds, ...rounds.slice(0, -1).toReversed()];

const HEAD_ROWS = { sides: 2, plain: 1 } as const;

const Slot = ({
	placement: p,
	offset,
	champion,
}: {
	placement: Placement;
	offset: number;
	champion: ReactNode;
}) => (
	<div
		className={clsx(
			"ds-bracket-slot",
			SIDE_CLASS[p.side],
			PAIR_CLASS[p.pair],
			p.hasPrev && "ds-bracket-in",
			p.hasNext && "ds-bracket-out",
		)}
		style={{
			gridColumn: p.column,
			gridRow: `${p.row + offset} / span ${p.span}`,
		}}
	>
		<SeriesCard
			series={p.series}
			champion={p.side === "final" ? champion : undefined}
		/>
	</div>
);

type SidesProps = {
	sides: [ReactNode, ReactNode];
	width: number;
};

const Sides = ({ sides, width }: SidesProps) => (
	<>
		<div
			className="ds-bracket-side"
			style={{ gridColumn: `1 / span ${width}` }}
		>
			{sides[0]}
		</div>
		<div
			className="ds-bracket-side ds-bracket-side-end"
			style={{ gridColumn: `${width + 2} / span ${width}` }}
		>
			{sides[1]}
		</div>
	</>
);

const RoundLabels = ({
	labels,
	row,
}: {
	labels: BracketRound[];
	row: number;
}) =>
	labels.map((round, i) => (
		<div
			key={i}
			className="ds-bracket-round"
			style={{ gridColumn: i + 1, gridRow: row }}
		>
			<span>{round.label}</span>
			{round.note ? <Text tone="sub">{round.note}</Text> : null}
		</div>
	));

// A playoff tree: every series is a two-team card, and lines join each pair of cards to the series their winners meet in
export const Bracket = ({
	label,
	rounds,
	layout = "mirrored",
	sides,
	champion,
}: {
	label: string;
	rounds: BracketRound[];
	layout?: BracketLayout;
	sides?: [ReactNode, ReactNode];
	champion?: ReactNode;
}) => {
	const mirrored = layout === "mirrored" && rounds.length > 1;
	const labels = columnLabels(rounds, mirrored ? "mirrored" : "forward");
	const offset = mirrored && sides ? HEAD_ROWS.sides : HEAD_ROWS.plain;
	const placements = mirrored
		? mirroredPlacements(rounds)
		: forwardPlacements(rounds);
	const style = { "--ds-bracket-cols": labels.length } as CSSProperties;
	return (
		<div className="ds-bracket-scroll">
			<div
				className={clsx("ds-bracket", champion && "ds-bracket-crowned")}
				role="group"
				aria-label={label}
				style={style}
			>
				{mirrored && sides ? (
					<Sides sides={sides} width={rounds.length - 1} />
				) : null}
				<RoundLabels labels={labels} row={offset} />
				{placements.map((p) => (
					<Slot
						key={p.series.key}
						placement={p}
						offset={offset + 1}
						champion={champion}
					/>
				))}
			</div>
		</div>
	);
};
