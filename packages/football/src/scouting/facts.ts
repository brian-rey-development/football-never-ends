import { getInjurySeverity } from "./injurySeverity.ts";
import { getPlayerKey } from "./noise.ts";
import { getGamesPlayed, getPlayShares } from "./playtime.ts";
import { hasInjuryNoise } from "./processNoise.ts";
import { type InjuryEntry, encodeInjuries } from "./encoding.ts";
import type { PlayerKey, ScoutingPlayer } from "./types.ts";
import type { ScoutingWorld } from "./world.ts";

// What the league announces about injuries is public, and a stored drop is not part of it. Only an injury that changes what a team can know is kept, since the rest could not change an estimate.
const getInjuryHistory = (p: ScoutingPlayer, numGames: number) => {
	if (p.injuries === undefined || p.injuries.length === 0) {
		return "";
	}
	const entries: InjuryEntry[] = [];
	for (const injury of p.injuries) {
		const severity = getInjurySeverity(injury.games, numGames);
		if (hasInjuryNoise(severity)) {
			entries.push({ season: injury.season, severity });
		}
	}
	return encodeInjuries(entries);
};

// What an estimate reads of a player that is the same for every team: who he is, what he played and which injuries were announced. It is worked out once per player and kept until something it was made from changes, because the same player is looked up for every team and every row.
export type PlayerFacts = {
	playerKey: PlayerKey;
	bornYear: number;
	draftYear: number;
	playShares: string;
	injuryHistory: string;
};

// What the facts were made from. The stats and the injuries are compared row by row, because a player's rows are added to and changed in place, and a count would miss a row that was changed.
type FactsSource = {
	season: number;
	phase: number;
	startingSeason: number;
	numGames: number;
	pid: number | undefined;
	firstName: string;
	lastName: string;
	bornYear: number;
	draftYear: number;
	stats: number[];
	injuries: number[];
};

const STATS_FIELDS = 3;
const INJURY_FIELDS = 2;

const takeStats = (p: ScoutingPlayer) => {
	const values: number[] = [];
	for (const row of p.stats) {
		values.push(row.season, getGamesPlayed(row), row.playoffs ? 1 : 0);
	}
	return values;
};

const takeInjuries = (p: ScoutingPlayer) => {
	const values: number[] = [];
	for (const injury of p.injuries ?? []) {
		values.push(injury.season, injury.games);
	}
	return values;
};

const takeSource = (p: ScoutingPlayer, world: ScoutingWorld): FactsSource => ({
	season: world.season,
	phase: world.phase,
	startingSeason: world.startingSeason,
	numGames: world.numGames,
	pid: p.pid,
	firstName: p.firstName,
	lastName: p.lastName,
	bornYear: p.born.year,
	draftYear: p.draft.year,
	stats: takeStats(p),
	injuries: takeInjuries(p),
});

const sameStats = (p: ScoutingPlayer, stored: readonly number[]) => {
	if (p.stats.length * STATS_FIELDS !== stored.length) {
		return false;
	}
	let i = 0;
	for (const row of p.stats) {
		if (
			row.season !== stored[i] ||
			!Object.is(getGamesPlayed(row), stored[i + 1]) ||
			(row.playoffs ? 1 : 0) !== stored[i + 2]
		) {
			return false;
		}
		i += STATS_FIELDS;
	}
	return true;
};

const sameInjuries = (p: ScoutingPlayer, stored: readonly number[]) => {
	const injuries = p.injuries ?? [];
	if (injuries.length * INJURY_FIELDS !== stored.length) {
		return false;
	}
	let i = 0;
	for (const injury of injuries) {
		if (injury.season !== stored[i] || injury.games !== stored[i + 1]) {
			return false;
		}
		i += INJURY_FIELDS;
	}
	return true;
};

const isSourceCurrent = (
	p: ScoutingPlayer,
	source: FactsSource,
	world: ScoutingWorld,
) =>
	source.season === world.season &&
	source.phase === world.phase &&
	source.startingSeason === world.startingSeason &&
	source.numGames === world.numGames &&
	source.pid === p.pid &&
	source.firstName === p.firstName &&
	source.lastName === p.lastName &&
	source.bornYear === p.born.year &&
	source.draftYear === p.draft.year &&
	sameStats(p, source.stats) &&
	sameInjuries(p, source.injuries);

const factsByPlayer = new WeakMap<
	ScoutingPlayer,
	{ source: FactsSource; facts: PlayerFacts }
>();

export const getPlayerFacts = (
	p: ScoutingPlayer,
	world: ScoutingWorld,
): PlayerFacts => {
	const cached = factsByPlayer.get(p);
	if (cached && isSourceCurrent(p, cached.source, world)) {
		return cached.facts;
	}
	const facts = {
		playerKey: getPlayerKey(p),
		bornYear: p.born.year,
		draftYear: p.draft.year,
		playShares: getPlayShares(p, p.draft.year, world),
		injuryHistory: getInjuryHistory(p, world.numGames),
	};
	factsByPlayer.set(p, { source: takeSource(p, world), facts });
	return facts;
};
