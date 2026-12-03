import { signed } from "@fne/kernel";
import { teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import { TIEBREAKERS } from "../../../common/constants.ts";
import {
	DivergingBar,
	FormStrip,
	TeamLabel,
	recordText,
	type Column,
	type MarkTeam,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	clinchText,
	type RaceRow,
	type StandingsTeam,
	type StandingsType,
	type StandingsView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

const LEADER = "–";

export type MarkOf = (t: StandingsTeam) => MarkTeam;

const TeamCell = ({
	t,
	season,
	mark,
}: {
	t: StandingsTeam;
	season: number;
	mark: MarkTeam;
}) => (
	<TeamLabel
		team={mark}
		name={`${t.seasonAttrs.region} ${t.seasonAttrs.name}`}
		href={teamUrl("roster", t.tid, season)}
	/>
);

type Split = "Home" | "Away" | "Div" | "Conf";

const splitRecord = (t: StandingsTeam, split: Split) =>
	recordText(
		t.seasonAttrs[`won${split}`],
		t.seasonAttrs[`lost${split}`],
		t.seasonAttrs[`tied${split}`],
	);

const gbText = (gb: number) => (gb === 0 ? LEADER : String(gb));

const diff = (t: StandingsTeam) => t.stats.pts - t.stats.oppPts;

type Context = Pick<
	StandingsView,
	"season" | "ties" | "otl" | "usePts" | "pointsFormula" | "showTiebreakers"
> & {
	type: StandingsType;
	markOf: MarkOf;
	clinched: boolean;
	userTid: number;
	diffMax: number;
};

const col = (
	key: string,
	label: ReactNode,
	cell: (t: StandingsTeam) => ReactNode,
	tip?: string,
): Column<StandingsTeam> => ({ key, label, cell, tip });

const teamColumn = ({ season, markOf }: Context): Column<StandingsTeam> => ({
	key: "team",
	label: copy.terms.team.label,
	align: "left",
	cell: (t) => <TeamCell t={t} season={season} mark={markOf(t)} />,
});

const recordColumns = (ctx: Context) => [
	col("won", copy.standings.columns.wins, (t) => t.seasonAttrs.won),
	col("lost", copy.standings.columns.losses, (t) => t.seasonAttrs.lost),
	...(ctx.ties
		? [col("tied", copy.standings.columns.ties, (t) => t.seasonAttrs.tied)]
		: []),
	...(ctx.otl
		? [
				col(
					"otl",
					copy.standings.columns.otl,
					(t) => t.seasonAttrs.otl,
					copy.standings.columns.otlTip,
				),
			]
		: []),
];

// A points formula replaces win percentage and games back, so the table ranks on what the league ranks on
const rankingColumns = (ctx: Context) =>
	ctx.usePts
		? [
				col(
					"pts",
					copy.standings.columns.pts,
					(t) => Math.round(t.seasonAttrs.pts),
					fill(copy.standings.columns.ptsTip, { formula: ctx.pointsFormula }),
				),
				col(
					"ptsPct",
					copy.standings.columns.ptsPct,
					(t) => helpers.roundWinp(t.seasonAttrs.ptsPct),
					copy.standings.columns.ptsPctTip,
				),
			]
		: [
				col("winp", copy.standings.columns.pct, (t) =>
					helpers.roundWinp(t.seasonAttrs.winp),
				),
				col(
					"gb",
					copy.standings.columns.gb,
					(t) => gbText(t.gb[ctx.type]),
					copy.standings.columns.gbTip,
				),
			];

const splitColumns = () => [
	col("home", copy.gameShared.home, (t) => splitRecord(t, "Home")),
	col("road", copy.standings.columns.road, (t) => splitRecord(t, "Away")),
	col("div", copy.standings.columns.div, (t) => splitRecord(t, "Div")),
	col("conf", copy.standings.columns.conf, (t) => splitRecord(t, "Conf")),
];

const DiffCell = ({
	t,
	max,
	subject,
}: {
	t: StandingsTeam;
	max: number;
	subject: boolean;
}) => (
	<>
		<DivergingBar
			value={diff(t)}
			max={max}
			tone={subject ? "accent" : "grey"}
		/>
		{signed(diff(t), 0)}
	</>
);

const scoringColumns = ({ diffMax, userTid }: Context) => [
	col("pf", copy.standings.columns.pf, (t) => t.stats.pts),
	col("pa", copy.standings.columns.pa, (t) => t.stats.oppPts),
	col(
		"diff",
		copy.standings.columns.diff,
		(t) => <DiffCell t={t} max={diffMax} subject={t.tid === userTid} />,
		copy.terms.pointDifferential.label,
	),
];

const LastTenCell = ({ t }: { t: StandingsTeam }) => {
	const record = t.seasonAttrs.lastTen;
	return (
		<span title={record}>
			<FormStrip
				results={t.recent}
				label={fill(copy.standings.columns.lastTenLabel, {
					record,
					results: t.recent.join(" "),
				})}
			/>
		</span>
	);
};

const formColumns = (ctx: Context) => [
	col("streak", copy.standings.columns.streak, (t) => t.seasonAttrs.streak),
	{
		...col("lastTen", copy.standings.columns.lastTen, (t) => (
			<LastTenCell t={t} />
		)),
		align: "left" as const,
	},
	...(ctx.clinched
		? [
				{
					...col("status", copy.terms.status.label, (t) => clinchText(t) ?? ""),
					align: "left" as const,
				},
			]
		: []),
	...(ctx.showTiebreakers
		? [
				{
					...col(
						"tiebreaker",
						copy.standings.columns.tiebreaker,
						(t) => (t.tiebreaker ? TIEBREAKERS[t.tiebreaker] : ""),
						copy.standings.columns.tiebreakerTip,
					),
					align: "left" as const,
				},
			]
		: []),
];

export const standingsColumns = (ctx: Context): Column<StandingsTeam>[] => [
	teamColumn(ctx),
	...recordColumns(ctx),
	...rankingColumns(ctx),
	...splitColumns(),
	...scoringColumns(ctx),
	...formColumns(ctx),
];

// The race only needs what decides a seed: the record, the distance to the line and whether it is settled
export const raceColumns = ({
	season,
	markOf,
	ties,
	title,
	clinched,
}: Pick<Context, "season" | "markOf" | "ties" | "clinched"> & {
	title: string;
}): Column<RaceRow>[] => [
	{
		key: "seed",
		label: copy.standings.columns.seed,
		align: "left",
		cell: (row) => row.seed,
	},
	{
		key: "team",
		label: title,
		align: "left",
		cell: (row) => (
			<TeamCell t={row.team} season={season} mark={markOf(row.team)} />
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: ({ team: t }) =>
			recordText(
				t.seasonAttrs.won,
				t.seasonAttrs.lost,
				ties ? t.seasonAttrs.tied : 0,
			),
	},
	{
		key: "back",
		label: copy.standings.columns.gb,
		tip: copy.standings.columns.raceGbTip,
		cell: (row) => (row.back === undefined ? "" : String(row.back)),
	},
	...(clinched
		? [
				{
					key: "status",
					label: copy.terms.status.label,
					align: "left" as const,
					cell: (row: RaceRow) => clinchText(row.team) ?? "",
				},
			]
		: []),
];
