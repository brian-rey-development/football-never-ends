import { pct, signed } from "@fne/kernel";
import { EPA_DIGITS } from "./format.ts";
import { EmptyState } from "@fne/ui";
import type { ReactNode } from "react";
import type { Line } from "../../util/matchCenter/breakdowns.ts";
import { Term } from "./Hint.tsx";
import { copy } from "../../copy.ts";

export type Column = {
	label: string;
	title?: string;
	value: (line: Line) => ReactNode;
};

const ratio = (a: number, b: number) => (b === 0 ? "–" : (a / b).toFixed(1));
const rate = (a: number, b: number) => (b === 0 ? "–" : pct(a / b));
const perPlay = (line: Line) =>
	line.plays === 0 ? "–" : signed(line.epa / line.plays, EPA_DIGITS);
const attempts = (line: Line) => line.plays - line.sacks;

export const COLUMNS = {
	cmpAtt: {
		label: copy.liveGame.columns.cmpAtt,
		value: (l) => `${l.completions}/${attempts(l)}`,
	},
	att: { label: copy.liveGame.columns.att, value: (l) => l.plays },
	yds: { label: copy.liveGame.columns.yds, value: (l) => l.yards },
	td: { label: copy.liveGame.columns.td, value: (l) => l.touchdowns },
	int: { label: copy.liveGame.columns.int, value: (l) => l.interceptions },
	sk: { label: copy.liveGame.columns.sk, value: (l) => l.sacks },
	ypc: {
		label: copy.liveGame.columns.ypc,
		title: copy.liveGame.glossary.ypc,
		value: (l) => ratio(l.yards, l.plays),
	},
	ypp: {
		label: copy.liveGame.columns.ypp,
		title: copy.terms.yardsPerPlay.label,
		value: (l) => ratio(l.yards, l.plays),
	},
	adot: {
		label: copy.liveGame.columns.adot,
		title: copy.liveGame.glossary.adot,
		value: (l) => ratio(l.airYards, attempts(l)),
	},
	cmpPct: {
		label: copy.liveGame.columns.cmpPct,
		title: copy.liveGame.glossary.cmpPct,
		value: (l) => rate(l.completions, attempts(l)),
	},
	epa: {
		label: copy.liveGame.columns.epa,
		title: copy.liveGame.glossary.epaPerPlay,
		value: perPlay,
	},
	success: {
		label: copy.liveGame.columns.success,
		title: copy.liveGame.glossary.successRate,
		value: (l) => rate(l.successes, l.plays),
	},
	explosive: {
		label: copy.liveGame.columns.explosive,
		title: copy.liveGame.glossary.explosiveRuns,
		value: (l) => l.explosive,
	},
} satisfies Record<string, Column>;

export const LineTable = ({
	lines,
	columns,
	first,
	empty,
}: {
	lines: readonly Line[];
	columns: readonly Column[];
	first: string;
	empty: string;
}) => {
	const shown = lines.filter((l) => l.plays > 0 || lines.length <= 3);
	if (lines.every((l) => l.plays === 0)) {
		return <EmptyState>{empty}</EmptyState>;
	}
	return (
		<div className="ds-table-wrap">
			<table className="ds-table">
				<thead>
					<tr>
						<th className="ds-left">{first}</th>
						{columns.map((c) => (
							<th key={c.label}>
								{c.title ? <Term tip={c.title}>{c.label}</Term> : c.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{shown.map((line) => (
						<tr key={line.key}>
							<td className="ds-left">{line.key}</td>
							{columns.map((c) => (
								<td key={c.label}>{c.value(line)}</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
};
