import clsx from "clsx";
import type { MatchSide } from "../match/MatchParts.tsx";
import { TeamLogoMark } from "./TeamLogoMark.tsx";

export type LineScoreRow = {
	side: MatchSide;
	leads: boolean;
	imgURL?: string;
	region: string;
	name: string;
	periods: readonly (string | number)[];
	total: number;
};

type LineScoreProps = {
	headings: readonly string[];
	totalLabel: string;
	rows: readonly LineScoreRow[];
};

const LineScoreHead = ({
	headings,
	totalLabel,
}: Omit<LineScoreProps, "rows">) => (
	<thead>
		<tr>
			<th className="l" />
			{headings.map((heading, i) => (
				<th key={i}>{heading}</th>
			))}
			<th className="total">{totalLabel}</th>
		</tr>
	</thead>
);

const LineScoreTeam = ({ row }: { row: LineScoreRow }) => (
	<div className="mc-ls-team">
		<TeamLogoMark imgURL={row.imgURL} size="linescore" />
		<span>
			<b>{row.region}</b>
			<small>{row.name}</small>
		</span>
	</div>
);

const LineScoreLine = ({ row }: { row: LineScoreRow }) => (
	<tr className={clsx(`t${row.side}`, row.leads && "lead")}>
		<td className="l">
			<LineScoreTeam row={row} />
		</td>
		{row.periods.map((points, i) => (
			<td key={i}>{points}</td>
		))}
		<td className="total">{row.total}</td>
	</tr>
);

// Points by period for both teams, the leader's row marked, each team named beside its logo
export const LineScore = ({ headings, totalLabel, rows }: LineScoreProps) => (
	<table className="mc-linescore">
		<LineScoreHead headings={headings} totalLabel={totalLabel} />
		<tbody>
			{rows.map((row) => (
				<LineScoreLine key={row.side} row={row} />
			))}
		</tbody>
	</table>
);
