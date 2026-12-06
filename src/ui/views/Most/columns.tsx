import { signed } from "@fne/kernel";
import type { ReactNode } from "react";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, teamUrl } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import { Text, type Column, type SortValue } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { mostCols } from "./extraColumns.ts";
import { getValue } from "./getValue.ts";
import {
	draftText,
	goatText,
	seasonStats,
	showsPeak,
	statusText,
	type ExtraCol,
	type MostView,
	type Ranked,
} from "./model.ts";

type TeamValue = { tid: number; abbrev: string };

export type MostColumnsInput = { view: MostView; challengeNoRatings: boolean };

const readableSort = (value: unknown): SortValue =>
	typeof value === "number" || typeof value === "string" ? value : undefined;

const extraValue = (
	p: Ranked,
	col: ExtraCol,
	{ challengeNoRatings }: MostColumnsInput,
): ReactNode => {
	const read = <Value,>() => getValue<Value>(p, col.key);
	if (col.colName === "Amount") {
		return helpers.formatCurrency(read<number>() / 1000, "M");
	}
	if (col.colName === "Prog") {
		return signed(read<number>(), 0);
	}
	if (col.colName === "GOAT") {
		return goatText(read<number>());
	}
	if (col.colName.startsWith("stat:")) {
		return helpers.roundStat(read<number>(), col.colName.slice("stat:".length));
	}
	if (col.colName === "Team") {
		const team = read<TeamValue>();
		return <a href={teamUrl("team_history", team.tid)}>{team.abbrev}</a>;
	}
	return col.colName === "Ovr" && !showsPeak(p, challengeNoRatings)
		? ""
		: read<ReactNode>();
};

const extraSort = (p: Ranked, col: ExtraCol): SortValue => {
	return col.colName === "Team"
		? getValue<TeamValue>(p, col.key).abbrev
		: readableSort(getValue<unknown>(p, col.key));
};

export const extraInfo = (col: ExtraCol) => {
	const info = getCols([col.colName], {}, mostCols)[0]!;
	return {
		label: col.colName === "Ovr" ? copy.most.columns.peakAbility : info.title,
		tip: info.desc,
	};
};

export const extraColumns = (input: MostColumnsInput): Column<Ranked>[] =>
	input.view.extraCols.map((col, i) => ({
		key: `extra${i}`,
		...extraInfo(col),
		ascendingFirst: col.colName === "Team",
		sortValue: (p) => extraSort(p, col),
		cell: (p) =>
			i === 0 ? (
				<strong>{extraValue(p, col, input)}</strong>
			) : (
				extraValue(p, col, input)
			),
	}));

const statColumns = ({ view }: MostColumnsInput): Column<Ranked>[] => {
	const season = seasonStats(view);
	const read = (p: Ranked, stat: MostView["stats"][number]) =>
		(season ? p.bestStats : p.careerStats)[stat];
	return view.stats.map((stat) => {
		const info = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: info.title,
			tip: fill(copy.most.statTip, {
				desc: info.desc ?? info.title,
				scope: season ? copy.most.thatSeason : copy.most.career,
			}),
			...(stat === "keyStats" ? { align: "left" as const, wrap: true } : {}),
			sortValue: (p) =>
				p.bestStats.season ? readableSort(read(p, stat)) : undefined,
			cell: (p) =>
				!p.bestStats.season ? "" : helpers.roundStat(read(p, stat), stat),
		};
	});
};

const playerColumn: Column<Ranked> = {
	key: "player",
	label: copy.terms.player.label,
	align: "left",
	sortValue: (p) => fullName(p),
	ascendingFirst: true,
	cell: (p) => (
		<PlayerCell
			pid={p.pid}
			name={fullName(p)}
			sub={[p.bestPos, draftText(p), statusText(p)]}
		/>
	),
};

const bestColumn: Column<Ranked> = {
	key: "best",
	label: copy.terms.bestSeason.label,
	align: "left",
	sortValue: (p) => p.bestStats.season,
	cell: (p) =>
		!p.bestStats.season ? (
			""
		) : (
			<>
				{p.bestStats.season}
				<Text tone="sub">{p.bestStats.abbrev}</Text>
			</>
		),
};

const peakColumn = ({
	challengeNoRatings,
}: MostColumnsInput): Column<Ranked> => ({
	key: "peak",
	label: copy.league.shared.peak,
	tip: copy.most.columns.peakTip,
	sortValue: (p) => (showsPeak(p, challengeNoRatings) ? p.peakOvr : undefined),
	cell: (p) => (showsPeak(p, challengeNoRatings) ? p.peakOvr : ""),
});

export const columns = (input: MostColumnsInput): Column<Ranked>[] => [
	{
		key: "rank",
		label: copy.league.shared.rank,
		ascendingFirst: true,
		sortValue: (p) => p.rank,
		cell: (p) => p.rank,
	},
	playerColumn,
	...extraColumns(input),
	bestColumn,
	peakColumn(input),
	...statColumns(input),
];
