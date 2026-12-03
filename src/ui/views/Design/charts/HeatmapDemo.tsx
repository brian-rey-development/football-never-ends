import { clamp, pct } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import { Panel } from "@fne/ui";
import { Heatmap, type HeatCell } from "@fne/ui";

const T = copy.designHeatmap;

const TEAMS = [
	{ key: "KC", strength: 9 },
	{ key: "BUF", strength: 8 },
	{ key: "SF", strength: 8 },
	{ key: "PHI", strength: 7 },
	{ key: "BAL", strength: 7 },
	{ key: "DET", strength: 6 },
	{ key: "DAL", strength: 5 },
	{ key: "MIA", strength: 5 },
	{ key: "CIN", strength: 4 },
	{ key: "GB", strength: 4 },
	{ key: "HOU", strength: 3 },
	{ key: "LAR", strength: 3 },
] as const;

const SUBJECT = "PHI";
const MEETINGS = 6;
const UNITS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB"] as const;
const LEAGUE_SIZE = 32;
const RANK_CENTER = (LEAGUE_SIZE + 1) / 2;
const RANK_EXTENT = (LEAGUE_SIZE - 1) / 2;
const HASH_A = 31;
const HASH_B = 17;
const SPREAD = 11;

const mix = (a: number, b: number) => (a * HASH_A + b * HASH_B) % SPREAD;

const winsOf = (i: number, j: number) => {
	const edge = TEAMS[i]!.strength - TEAMS[j]!.strength;
	const noise = mix(Math.min(i, j), Math.max(i, j)) - Math.floor(SPREAD / 2);
	const wins = Math.round(MEETINGS / 2 + edge / 3 + noise / 4);
	return clamp(wins, 0, MEETINGS);
};

const headToHead = (rowKey: string, colKey: string): HeatCell | undefined => {
	if (rowKey === colKey) {
		return undefined;
	}
	const i = TEAMS.findIndex((t) => t.key === rowKey);
	const j = TEAMS.findIndex((t) => t.key === colKey);
	const wins = i < j ? winsOf(i, j) : MEETINGS - winsOf(j, i);
	return {
		value: wins / MEETINGS,
		text: `${wins}-${MEETINGS - wins}`,
		title: fill(T.headToHead.cell, {
			row: rowKey,
			record: `${wins}-${MEETINGS - wins}`,
			col: colKey,
			meetings: MEETINGS,
		}),
	};
};

const unitRank = (rowKey: string, colKey: string): HeatCell => {
	const i = TEAMS.findIndex((t) => t.key === rowKey);
	const u = UNITS.indexOf(colKey as (typeof UNITS)[number]);
	const base = LEAGUE_SIZE - TEAMS[i]!.strength * 3;
	const rank = Math.min(
		LEAGUE_SIZE,
		Math.max(1, base + mix(i + 3, u + 5) - Math.floor(SPREAD / 2)),
	);
	return {
		value: rank,
		title: fill(T.units.cell, {
			row: rowKey,
			col: colKey,
			rank,
			size: LEAGUE_SIZE,
		}),
	};
};

const rows = TEAMS.map((t) => ({
	key: t.key,
	label: t.key,
	subject: t.key === SUBJECT,
}));
const teamCols = TEAMS.map((t) => ({ key: t.key, label: t.key }));
const unitCols = UNITS.map((u) => ({ key: u, label: u }));

export const HeatmapDemo = () => (
	<>
		<Panel
			title={T.headToHead.title}
			sub={fill(T.headToHead.sub, { meetings: MEETINGS })}
			span={6}
		>
			<Heatmap
				label={T.headToHead.label}
				rows={rows}
				cols={teamCols}
				cell={headToHead}
				scale={{ kind: "diverging", center: 0.5, extent: 0.5 }}
				format={pct}
				legend={{ low: T.headToHead.low, high: T.headToHead.high }}
			/>
		</Panel>
		<Panel
			title={T.units.title}
			sub={fill(T.units.sub, { size: LEAGUE_SIZE })}
			span={6}
		>
			<Heatmap
				label={T.units.label}
				rows={rows}
				cols={unitCols}
				cell={unitRank}
				scale={{
					kind: "diverging",
					center: RANK_CENTER,
					extent: RANK_EXTENT,
				}}
				higherIsBetter={false}
				format={String}
				legend={{ low: T.units.low, high: T.units.high }}
			/>
		</Panel>
	</>
);
