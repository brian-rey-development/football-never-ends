import type { ReactNode } from "react";
import { signed } from "@fne/kernel";
import { copy } from "../../copy.ts";
import { rangeLabel } from "@fne/football";
import { TeamCell } from "../../components/Cells.tsx";
import { getCols } from "../../util/getCols.ts";
import { frivolitiesTeamSeasonsCols } from "./extraColumns.ts";
import {
	trendOf,
	type Column,
	type SortValue,
	VisuallyHidden,
	Text,
	TextLink,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { getValue } from "../Most/getValue.ts";
import type { SeasonsView, TeamSeason } from "./model.ts";

type ExtraCol = SeasonsView["extraCols"][number];

const extraText = (ts: TeamSeason, col: ExtraCol) => {
	const value = getValue<ReactNode>(ts, col.key);
	return col.colName === "AvgAge" ? Number(value).toFixed(1) : value;
};

const extraSort = (ts: TeamSeason, col: ExtraCol): SortValue => {
	const value = getValue<unknown>(ts, col.keySort ?? col.key);
	return typeof value === "number" || typeof value === "string"
		? value
		: undefined;
};

const diffOf = (ts: TeamSeason) => ts.pts - ts.oppPts;

const DiffCell = ({ ts }: { ts: TeamSeason }) => {
	const diff = diffOf(ts);
	const trend = trendOf(diff);
	return (
		<Text tone={trend === "neutral" ? undefined : trend}>
			{signed(diff, 0)}
		</Text>
	);
};

const teamName = (ts: TeamSeason) => `${ts.region} ${ts.name}`;

const baseColumns: Column<TeamSeason>[] = [
	{
		key: "rank",
		label: copy.league.shared.rank,
		ascendingFirst: true,
		sortValue: (ts) => ts.rank,
		cell: (ts) => ts.rank,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		sortValue: teamName,
		ascendingFirst: true,
		cell: (ts) => (
			<TeamCell tid={ts.tid} name={{ text: teamName(ts) }} season={ts.season} />
		),
	},
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		sortValue: (ts) => ts.season,
		cell: (ts) => (
			<a href={helpers.leagueUrl(["standings", ts.season])}>{ts.season}</a>
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		sortValue: (ts) => ts.winp,
		cell: (ts) => (
			<>
				<strong>{helpers.formatRecord(ts)}</strong>
				<Text tone="sub">{helpers.roundWinp(ts.winp)}</Text>
			</>
		),
	},
	{
		key: "diff",
		label: copy.frivolitiesTeamSeasons.columns.diff,
		sortValue: diffOf,
		cell: (ts) => <DiffCell ts={ts} />,
	},
	{
		key: "ovr",
		label: copy.frivolitiesTeamSeasons.columns.rating,
		tip: copy.frivolitiesTeamSeasons.columns.ratingTip,
		sortValue: (ts) => ts.ovr,
		cell: (ts) =>
			ts.ovr === undefined ? "" : rangeLabel({ lo: ts.ovr, hi: ts.ovr }),
	},
];

const playoffsColumn: Column<TeamSeason> = {
	key: "playoffs",
	label: <VisuallyHidden>{copy.terms.playoffs.label}</VisuallyHidden>,
	cell: (ts) => (
		<TextLink href={helpers.leagueUrl(["playoffs", ts.season])}>
			{copy.terms.playoffs.label}
		</TextLink>
	),
};

export const columns = (view: SeasonsView): Column<TeamSeason>[] => [
	...baseColumns,
	...view.extraCols.map((col, i): Column<TeamSeason> => {
		const info = getCols([col.colName], {}, frivolitiesTeamSeasonsCols)[0]!;
		return {
			key: `extra${i}`,
			label: info.title,
			tip: info.desc,
			align: "left",
			sortValue: (ts) => extraSort(ts, col),
			cell: (ts) => extraText(ts, col),
		};
	}),
	playoffsColumn,
];
