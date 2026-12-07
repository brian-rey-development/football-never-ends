import { pct, signed } from "@fne/kernel";
import {
	TeamCompare,
	type CompareGroup,
	type CompareRow,
	type CompareShare,
} from "@fne/ui";
import type { Pair, TeamSummary } from "../../util/matchCenter/index.ts";
import type { BoardTeam } from "./matchScoreboard.tsx";
import { Term } from "./Hint.tsx";
import { duration } from "./format.ts";
import { copy } from "../../copy.ts";

type Row = {
	label: string;
	title?: string;
	value: (t: TeamSummary) => number | undefined;
	text: (t: TeamSummary) => string;
	lowerIsBetter?: boolean;
};

type Group = { title: string; rows: Row[] };

const whole = (key: "yards" | "passYards" | "rushYards" | "firstDowns") => ({
	value: (t: TeamSummary) => t[key],
	text: (t: TeamSummary) => String(Math.round(t[key])),
});

const optional = (
	value: (t: TeamSummary) => number | undefined,
	format: (v: number) => string,
) => ({
	value,
	text: (t: TeamSummary) => {
		const v = value(t);
		return v === undefined ? "–" : format(v);
	},
});

const thirdDownRate = (t: TeamSummary) =>
	t.thirdDowns[1] === 0 ? undefined : t.thirdDowns[0] / t.thirdDowns[1];

const GROUPS: Group[] = [
	{
		title: copy.liveGame.comparison.production,
		rows: [
			{ label: copy.gameShared.stats.totalYards, ...whole("yards") },
			{
				label: copy.terms.passingYards.label,
				title: copy.liveGame.glossary.passingYards,
				...whole("passYards"),
			},
			{ label: copy.terms.rushingYards.label, ...whole("rushYards") },
			{
				label: copy.gameShared.stats.firstDowns,
				title: copy.liveGame.glossary.firstDowns,
				...whole("firstDowns"),
			},
		],
	},
	{
		title: copy.liveGame.comparison.efficiency,
		rows: [
			{
				label: copy.terms.yardsPerPlay.label,
				...optional(
					(t) => (t.plays === 0 ? undefined : t.yardsPerPlay),
					(v) => v.toFixed(1),
				),
			},
			{
				label: copy.gameShared.stats.epaPerPlay,
				title: copy.liveGame.glossary.epaPerPlay,
				...optional((t) => t.epaPerPlay, signed),
			},
			{
				label: copy.terms.successRate.label,
				title: copy.liveGame.glossary.successRate,
				...optional((t) => t.successRate, pct),
			},
		],
	},
	{
		title: copy.liveGame.comparison.execution,
		rows: [
			{
				label: copy.gameShared.stats.thirdDowns,
				title: copy.liveGame.glossary.thirdDowns,
				value: thirdDownRate,
				text: (t) => `${t.thirdDowns[0]}/${t.thirdDowns[1]}`,
			},
			{
				label: copy.gameShared.stats.explosivePlays,
				title: copy.liveGame.glossary.explosive,
				value: (t) => t.explosive,
				text: (t) => String(t.explosive),
			},
			{
				label: copy.gameShared.stats.turnovers,
				title: copy.liveGame.glossary.turnovers,
				value: (t) => t.turnovers,
				text: (t) => String(t.turnovers),
				lowerIsBetter: true,
			},
			{
				label: copy.gameShared.stats.possession,
				title: copy.liveGame.glossary.possession,
				value: (t) => t.possessionSeconds,
				text: (t) => duration(t.possessionSeconds),
			},
		],
	},
];

const leaderOf = (row: Row, summaries: Pair<TeamSummary>) => {
	const [a, b] = [row.value(summaries[0]), row.value(summaries[1])];
	if (a === undefined || b === undefined || a === b) {
		return undefined;
	}
	return a > b !== !!row.lowerIsBetter ? 0 : 1;
};

const compareRow = (row: Row, summaries: Pair<TeamSummary>): CompareRow => ({
	key: row.label,
	label: row.title ? <Term tip={row.title}>{row.label}</Term> : row.label,
	values: [row.text(summaries[0]), row.text(summaries[1])],
	leads: leaderOf(row, summaries),
});

const yardShare = (
	summaries: Pair<TeamSummary>,
	teams: readonly [BoardTeam, BoardTeam],
): CompareShare | undefined => {
	const [home, away] = [
		Math.max(0, summaries[0].yards),
		Math.max(0, summaries[1].yards),
	];
	const total = home + away;
	if (total === 0) {
		return undefined;
	}
	return {
		title: copy.liveGame.comparison.yardShare,
		shares: [home, away],
		labels: [
			`${pct(home / total)} ${teams[0].abbrev}`,
			`${teams[1].abbrev} ${pct(away / total)}`,
		],
	};
};

export const TeamComparison = ({
	summaries,
	teams,
}: {
	summaries: Pair<TeamSummary>;
	teams: readonly [BoardTeam, BoardTeam];
}) => (
	<TeamCompare
		teams={teams}
		groups={GROUPS.map((group): CompareGroup => ({
			title: group.title,
			rows: group.rows.map((row) => compareRow(row, summaries)),
		}))}
		share={yardShare(summaries, teams)}
	/>
);
