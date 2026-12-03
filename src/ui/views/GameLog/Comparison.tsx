import { Meter, PairedBarList, type PairedBarRow } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import { duration } from "../LiveGame/format.ts";
import { savedTotals, type SavedGame, type SavedTotals } from "./model.ts";

const DASH = "–";
const S = copy.gameShared.stats;

type Stat = {
	label: string;
	value: (t: SavedTotals) => number | undefined;
	text: (t: SavedTotals) => string;
	lowerIsBetter?: boolean;
};

type Side = "away" | "home";
type Figure = { value: number | undefined; text: string };
type Row = { label: string; away: Figure; home: Figure; lead?: Side };

const whole = (key: "yards" | "passYards" | "rushYards") => ({
	value: (t: SavedTotals) => t[key],
	text: (t: SavedTotals) => String(Math.round(t[key])),
});

const fewer = (key: "turnovers" | "sacksAllowed") => ({
	value: (t: SavedTotals) => t[key],
	text: (t: SavedTotals) => String(t[key]),
	lowerIsBetter: true,
});

const STATS: Stat[] = [
	{ label: S.totalYards, ...whole("yards") },
	{ label: copy.terms.passingYards.label, ...whole("passYards") },
	{ label: copy.terms.rushingYards.label, ...whole("rushYards") },
	{
		label: copy.terms.yardsPerPlay.label,
		value: (t) => t.yardsPerPlay,
		text: (t) => t.yardsPerPlay?.toFixed(1) ?? DASH,
	},
	{ label: S.turnovers, ...fewer("turnovers") },
	{ label: copy.gameLog.stats.sacksAllowed, ...fewer("sacksAllowed") },
	{
		label: copy.gameLog.stats.penalties,
		value: (t) => t.penaltyYards,
		text: (t) =>
			fill(copy.gameLog.stats.penaltyText, {
				count: t.penalties,
				yards: t.penaltyYards,
			}),
		lowerIsBetter: true,
	},
	{
		label: S.possession,
		value: (t) => t.possessionSeconds,
		text: (t) =>
			t.possessionSeconds === undefined ? DASH : duration(t.possessionSeconds),
	},
];

const leadOf = (
	stat: Stat,
	away: SavedTotals,
	home: SavedTotals,
): Side | undefined => {
	const [a, h] = [stat.value(away), stat.value(home)];
	if (a === undefined || h === undefined || a === h) {
		return undefined;
	}
	return a > h !== !!stat.lowerIsBetter ? "away" : "home";
};

const figureOf = (stat: Stat, totals: SavedTotals): Figure => ({
	value: stat.value(totals),
	text: stat.text(totals),
});

// A stat neither team has a figure for, such as possession in a game saved without it, is left out instead of printing two dashes
const rowsOf = (away: SavedTotals, home: SavedTotals): Row[] =>
	STATS.filter(
		(stat) => stat.value(away) !== undefined || stat.value(home) !== undefined,
	).map((stat) => ({
		label: stat.label,
		away: figureOf(stat, away),
		home: figureOf(stat, home),
		lead: leadOf(stat, away, home),
	}));

// Each row is its own unit, so its bars share a scale from zero to the larger figure and the shorter one shows the gap
const cellOf = (row: Row, side: Side, subject: boolean) => {
	const { value, text } = row[side];
	const max = Math.max(row.away.value ?? 0, row.home.value ?? 0);
	const figure = row.lead === side ? <strong>{text}</strong> : text;
	return {
		bar:
			value === undefined ? null : (
				<Meter
					value={value}
					domain={[0, max]}
					tone={subject ? "accent" : "grey"}
				/>
			),
		value: figure,
	};
};

const pairedRows = (rows: Row[], userSide: Side | undefined): PairedBarRow[] =>
	rows.map((row) => ({
		key: row.label,
		label: row.label,
		left: cellOf(row, "away", userSide === "away"),
		right: cellOf(row, "home", userSide === "home"),
	}));

type TotalsSide = { abbrev: string; totals: SavedTotals; tid?: number };

const userSideOf = (
	away: TotalsSide,
	home: TotalsSide,
	userTid: number,
): Side | undefined =>
	away.tid === userTid ? "away" : home.tid === userTid ? "home" : undefined;

// Each stat on one line with both teams' figures and bars on a shared scale, the better figure in bold
const TotalsComparison = ({
	away,
	home,
}: {
	away: TotalsSide;
	home: TotalsSide;
}) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<PairedBarList
			label={copy.gameLog.stats.stat}
			headings={[away.abbrev, home.abbrev]}
			rows={pairedRows(
				rowsOf(away.totals, home.totals),
				userSideOf(away, home, userTid),
			)}
		/>
	);
};

// The totals a finished game keeps for each team
export const SavedComparison = ({ game }: { game: SavedGame }) => {
	const [home, away] = game.teams;
	return (
		<TotalsComparison
			away={{ abbrev: away.abbrev, totals: savedTotals(away), tid: away.tid }}
			home={{ abbrev: home.abbrev, totals: savedTotals(home), tid: home.tid }}
		/>
	);
};
