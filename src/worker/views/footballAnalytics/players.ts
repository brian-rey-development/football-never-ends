import { derive, type PlayerBar, stat, type StatTotals } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { posInSeason, regularRows } from "../footballProfile/pool.ts";

type Measured = { p: Player; t: StatTotals };

const BAR_LIMIT = 12;
const SACK_LIMIT = 6;
const s = stat;

const add = (acc: Record<string, number>, row: object) => {
	for (const [key, value] of Object.entries(row)) {
		if (typeof value === "number") {
			acc[key] = (acc[key] ?? 0) + value;
		}
	}
	return acc;
};

// Only the rows played for this team, so a player traded mid-season counts once on each side
export const teamPlayerTotals = (
	players: Player[],
	tid: number,
	season: number,
): Measured[] =>
	players.flatMap((p) => {
		const rows = regularRows(p, season).filter((row) => row.tid === tid);
		return rows.length > 0 ? [{ p, t: derive(rows.reduce(add, {})) }] : [];
	});

const bar = (
	{ p, t: _t }: Measured,
	season: number,
	value: number,
	note: string,
): PlayerBar => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	pos: posInSeason(p, season) ?? "",
	value,
	note,
});

const busiest = (list: Measured[], volume: (t: StatTotals) => number) =>
	list
		.filter((m) => volume(m.t) > 0)
		.toSorted((a, b) => volume(b.t) - volume(a.t))
		.slice(0, BAR_LIMIT);

const offenseVolume = (t: StatTotals) =>
	s(t, "drb") + s(t, "rusPly") + s(t, "tgtTrk");

// A pass counts for the passer and for the target, as in public play by play models
export const offenseBars = (list: Measured[], season: number) =>
	busiest(list, offenseVolume)
		.map((m) =>
			bar(
				m,
				season,
				s(m.t, "drbEpa") + s(m.t, "rusEpa") + s(m.t, "tgtEpa"),
				`${offenseVolume(m.t)} plays`,
			),
		)
		.toSorted((a, b) => b.value - a.value);

export const coverageBars = (list: Measured[], season: number) =>
	busiest(list, (t) => s(t, "covTgt"))
		.map((m) => bar(m, season, s(m.t, "covEpa"), `${s(m.t, "covTgt")} targets`))
		.toSorted((a, b) => a.value - b.value);

export const sackBars = (list: Measured[], season: number) =>
	busiest(list, (t) => s(t, "defSk"))
		.slice(0, SACK_LIMIT)
		.map((m) =>
			bar(
				m,
				season,
				s(m.t, "defSk"),
				`${s(m.t, "defTckLoss")} tackles for loss`,
			),
		);
