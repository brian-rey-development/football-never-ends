import { pct, signed } from "@fne/kernel";
import type { TeamNum } from "@fne/football";
import type { Pair, TeamSummary } from "../../util/matchCenter/index.ts";
import { TeamLogo, type BoardTeam } from "./matchScoreboard.tsx";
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

const CompareRow = ({
	row,
	summaries,
}: {
	row: Row;
	summaries: Pair<TeamSummary>;
}) => {
	const lead = leaderOf(row, summaries);
	const cell = (t: TeamNum) => (
		<span className={lead === t ? "lead" : undefined}>
			{row.text(summaries[t])}
		</span>
	);
	return (
		<div className="mc-cmp-row">
			{cell(1)}
			<em>
				{row.title ? <Term tip={row.title}>{row.label}</Term> : row.label}
			</em>
			{cell(0)}
		</div>
	);
};

const YardShare = ({
	summaries,
	teams,
}: {
	summaries: Pair<TeamSummary>;
	teams: readonly [BoardTeam, BoardTeam];
}) => {
	const [home, away] = [
		Math.max(0, summaries[0].yards),
		Math.max(0, summaries[1].yards),
	];
	const total = home + away;
	if (total === 0) {
		return null;
	}
	return (
		<div className="mc-share">
			<h3 className="mc-h3">{copy.liveGame.comparison.yardShare}</h3>
			<div className="mc-share-bar">
				<i className="t1" style={{ flexGrow: away }} />
				<i className="t0" style={{ flexGrow: home }} />
			</div>
			<div className="mc-share-vals">
				<span className="t1 mc-team-ink">
					{teams[1].abbrev} {pct(away / total)}
				</span>
				<span className="t0 mc-team-ink">
					{pct(home / total)} {teams[0].abbrev}
				</span>
			</div>
		</div>
	);
};

export const TeamComparison = ({
	summaries,
	teams,
}: {
	summaries: Pair<TeamSummary>;
	teams: readonly [BoardTeam, BoardTeam];
}) => (
	<div className="mc-cmp">
		<div className="mc-cmp-head">
			{([1, 0] as const).map((tn) => (
				<span key={tn} className={`t${tn}`}>
					<TeamLogo team={teams[tn]} className="mc-cmp-logo" />
					<b className="mc-team-ink">{teams[tn].abbrev}</b>
				</span>
			))}
		</div>
		{GROUPS.map((group) => (
			<section key={group.title}>
				<h3 className="mc-h3">{group.title}</h3>
				{group.rows.map((row) => (
					<CompareRow key={row.label} row={row} summaries={summaries} />
				))}
			</section>
		))}
		<YardShare summaries={summaries} teams={teams} />
	</div>
);
