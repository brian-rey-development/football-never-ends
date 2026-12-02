import { clamp01 } from "@fne/kernel";
import { encodeShares, type ShareEntry } from "./encoding.ts";
import type { ScoutingPlayer, ScoutingStatsRow } from "./types.ts";
import { PLAYOFFS_PHASE, type ScoutingWorld } from "./world.ts";

const SHARE_DECIMALS = 2;
const SHARE_SCALE = 10 ** SHARE_DECIMALS;
// How much of a full-time season one stats row shows the player playing, as a number of games. This is the only place that decides it, so snap counts can replace it when the engine records them. The closest field per sport: starts in football, where a backup is a player the market sees little of, minutes in basketball, where a sixth man plays like a starter, and games played in hockey and baseball, where nearly every player on the active roster takes part in a game.
export const getGamesPlayed: (row: ScoutingStatsRow) => number = (row) =>
	row.gs ?? 0;

const toShare = (games: number, numGames: number) => {
	const share = games / Math.max(1, numGames);
	return Number.isFinite(share)
		? Math.round(clamp01(share) * SHARE_SCALE) / SHARE_SCALE
		: 0;
};

// Games played in each season after the draft, indexed from the first of them
const getRegularSeasonGames = (p: ScoutingPlayer, draftYear: number) => {
	const games: number[] = [];
	for (const row of p.stats) {
		const index = row.season - draftYear - 1;
		if (!row.playoffs && index >= 0) {
			games[index] = (games[index] ?? 0) + getGamesPlayed(row);
		}
	}
	return games;
};

const FULL_SHARE = 1;

// A season is only done once the playoffs are. Until then it has shown the market nothing yet, which keeps what the market knows from changing with every game, and from counting the season before twice.
const isSeasonDone = (season: number, current: number, phase: number) =>
	season < current || phase > PLAYOFFS_PHASE;

// The share of a full-time season the market saw the player play in each season after his draft, up to the last one that is done. Seasons before the league began have no stats rows, and are taken as full, which is what every player there had before this existed. A prospect's draft season has no share, because what the market knows of him then is the scouting budget alone.
export const getPlayShares = (
	p: ScoutingPlayer,
	draftYear: number,
	{ season, phase, numGames, startingSeason }: ScoutingWorld,
) => {
	const games = getRegularSeasonGames(p, draftYear);
	const entries: ShareEntry[] = [];
	for (let t = draftYear + 1; t <= season; t++) {
		const share =
			t < startingSeason
				? FULL_SHARE
				: isSeasonDone(t, season, phase)
					? toShare(games[t - draftYear - 1] ?? 0, numGames)
					: 0;
		if (share > 0) {
			entries.push({ season: t, share });
		}
	}
	return encodeShares(entries);
};
