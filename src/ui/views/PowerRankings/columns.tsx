import { signed, rangeFromTuple } from "@fne/kernel";
import { teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import {
	Meter,
	TeamLabel,
	Text,
	type Column,
	type MarkTeam,
	type SortValue,
} from "@fne/ui";
import { AbilityCell } from "../../components/ScoutedRange.tsx";
import {
	oddsOf,
	oddsSortValue,
	leagueAverages,
	oddsText,
	recordOf,
	teamName,
	visibleRating,
	type RankedTeam,
	type RankingsView,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

export type Ctx = {
	view: RankingsView;
	markOf: (t: RankedTeam) => MarkTeam;
	showRatings: boolean;
};

const col = (
	key: string,
	label: ReactNode,
	cell: (t: RankedTeam) => ReactNode,
	sortValue: (t: RankedTeam) => SortValue,
	tip?: string,
): Column<RankedTeam> => ({ key, label, cell, tip, sortValue });

const teamColumns = (ctx: Ctx): Column<RankedTeam>[] => [
	{
		...col(
			"rank",
			copy.powerRankings.columns.rank,
			(t) => t.powerRankings.rank,
			(t) => t.powerRankings.rank,
		),
		ascendingFirst: true,
	},
	{
		...col(
			"team",
			copy.terms.team.label,
			(t) => (
				<TeamLabel
					team={ctx.markOf(t)}
					name={teamName(t)}
					href={teamUrl("roster", t.tid, ctx.view.season)}
				/>
			),
			teamName,
		),
		align: "left",
		ascendingFirst: true,
		note: copy.powerRankings.leagueAverage,
	},
];

const OddsCell = ({
	ctx,
	t,
	kind,
}: {
	ctx: Ctx;
	t: RankedTeam;
	kind: "playoffs" | "title";
}) => (
	<>
		<Meter value={oddsOf(ctx.view, t.tid, kind)?.prob ?? 0} />
		{oddsText(ctx.view, t.tid, kind)}
	</>
);

const oddsColumns = (ctx: Ctx) =>
	ctx.view.teamOddsAvailable
		? [
				col(
					"playoffs",
					copy.terms.playoffs.label,
					(t) => <OddsCell ctx={ctx} t={t} kind="playoffs" />,
					(t) => oddsSortValue(ctx.view, t, "playoffs"),
				),
				col(
					"title",
					copy.powerRankings.columns.titleOdds,
					(t) => <OddsCell ctx={ctx} t={t} kind="title" />,
					(t) => oddsSortValue(ctx.view, t, "title"),
				),
			]
		: [];

// Nearly every team has someone hurt, so only a drop big enough to change a game is marked
const NOTABLE_DROP = 3;

const LAST_TEN = 10;

const injuryDrop = (t: RankedTeam) =>
	Math.round(t.powerRankings.ovr - t.powerRankings.ovrCurrent);

// Today's injuries only earn a line under the rating when they cost enough to change a game
const RatingCell = ({ t }: { t: RankedTeam }) => {
	const drop = injuryDrop(t);
	return (
		<>
			<AbilityCell
				range={rangeFromTuple(t.powerRankings.ovr, t.powerRankings.ovrRange)}
			/>
			{drop >= NOTABLE_DROP ? (
				<Text tone="sub">
					<Text tone="worse">
						{fill(copy.powerRankings.columns.injuryDrop, { drop })}
					</Text>
				</Text>
			) : null}
		</>
	);
};

const ratingColumns = (ctx: Ctx) =>
	ctx.showRatings
		? [
				col(
					"ovr",
					copy.powerRankings.columns.rating,
					(t) => <RatingCell t={t} />,
					visibleRating,
					copy.powerRankings.columns.ratingTip,
				),
			]
		: [];

export const rankingColumns = (ctx: Ctx): Column<RankedTeam>[] => {
	const average = leagueAverages(ctx.view);
	return [
		...teamColumns(ctx),
		col(
			"record",
			copy.terms.record.label,
			recordOf,
			(t) => t.seasonAttrs.won - t.seasonAttrs.lost,
		),
		...(ctx.view.teams.some((t) => t.stats.gp > LAST_TEN)
			? [
					{
						key: "lastTen",
						label: copy.powerRankings.columns.lastTen,
						cell: (t: RankedTeam) => t.seasonAttrs.lastTen,
					},
				]
			: []),
		{
			...col(
				"margin",
				copy.powerRankings.columns.margin,
				(t) => signed(t.stats.mov, 1),
				(t) => t.stats.mov,
			),
			note:
				average.margin === undefined ? undefined : signed(average.margin, 1),
		},
		...ratingColumns(ctx),
		...oddsColumns(ctx),
		{
			...col(
				"age",
				copy.terms.age.label,
				(t) => t.powerRankings.avgAge?.toFixed(1),
				(t) => t.powerRankings.avgAge,
				copy.powerRankings.columns.ageTip,
			),
			ascendingFirst: true,
			note: average.age?.toFixed(1),
		},
	];
};
