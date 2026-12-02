import type { CollegeStanding, CollegeTeam } from "../types.ts";

export type PlayedGame = {
	week: number;
	home: number;
	away: number;
	score: [number, number];
	conference: boolean;
	neutral?: boolean;
};

const SIDES = [0, 1] as const;

const blank = (ctid: number): CollegeStanding => ({
	ctid,
	won: 0,
	lost: 0,
	confWon: 0,
	confLost: 0,
	pf: 0,
	pa: 0,
});

const record = (row: CollegeStanding, game: PlayedGame, side: 0 | 1) => {
	const [pf, pa] = [game.score[side], game.score[1 - side]!];
	const won = pf > pa;
	row.pf += pf;
	row.pa += pa;
	row.won += Number(won);
	row.lost += Number(!won);
	row.confWon += Number(won && game.conference);
	row.confLost += Number(!won && game.conference);
};

export const buildStandings = (
	teams: CollegeTeam[],
	games: PlayedGame[],
): CollegeStanding[] => {
	const rows = new Map(teams.map((team) => [team.ctid, blank(team.ctid)]));
	for (const game of games) {
		SIDES.forEach((side) =>
			record(rows.get(side === 0 ? game.home : game.away)!, game, side),
		);
	}
	return [...rows.values()];
};

export const divisionKey = (team: CollegeTeam) =>
	`${team.conference}/${team.division}`;

const share = (won: number, lost: number) =>
	won + lost === 0 ? 0 : won / (won + lost);

const winnerOf = (game: PlayedGame) =>
	game.score[0] > game.score[1] ? game.home : game.away;

// Wins in the games the tied teams played against each other
const winsAmong = (ctid: number, tied: Set<number>, games: PlayedGame[]) =>
	games.filter(
		(game) =>
			tied.has(game.home) && tied.has(game.away) && winnerOf(game) === ctid,
	).length;

const confShare = (row: CollegeStanding) => share(row.confWon, row.confLost);

// Conference record, then the games between the tied teams, then overall wins, then points, then number
const ordered = (rows: CollegeStanding[], games: PlayedGame[]) => {
	const tiedWith = (row: CollegeStanding) =>
		new Set(
			rows.filter((r) => confShare(r) === confShare(row)).map((r) => r.ctid),
		);
	const keys = (row: CollegeStanding) => [
		confShare(row),
		winsAmong(row.ctid, tiedWith(row), games),
		row.won,
		row.pf - row.pa,
		-row.ctid,
	];
	const keyed = rows.map((row) => ({ ctid: row.ctid, keys: keys(row) }));
	return keyed.sort(byKeys).map((row) => row.ctid);
};

const byKeys = (a: { keys: number[] }, b: { keys: number[] }) => {
	const at = a.keys.findIndex((key, i) => key !== b.keys[i]);
	return at < 0 ? 0 : b.keys[at]! - a.keys[at]!;
};

// Every program's record, with each division in the order that picks its title game. Only the regular season decides that order, so a postseason result changes a record and not a place.
export const standingsInOrder = (
	teams: CollegeTeam[],
	games: PlayedGame[],
	regularWeeks: number,
): CollegeStanding[] => {
	const regular = games.filter((game) => game.week <= regularWeeks);
	const order = divisionOrder(teams, buildStandings(teams, regular), regular);
	const place = new Map(
		[...order.values()].flat().map((ctid, index) => [ctid, index]),
	);
	return buildStandings(teams, games).sort(
		(a, b) => place.get(a.ctid)! - place.get(b.ctid)!,
	);
};

const gamesByDivision = (teams: CollegeTeam[], games: PlayedGame[]) => {
	const divisionOf = new Map(
		teams.map((team) => [team.ctid, divisionKey(team)]),
	);
	const byDivision = new Map<string, PlayedGame[]>();
	for (const game of games) {
		const key = divisionOf.get(game.home);
		if (key === undefined || key !== divisionOf.get(game.away)) {
			continue;
		}
		const inside = byDivision.get(key);
		if (inside) {
			inside.push(game);
		} else {
			byDivision.set(key, [game]);
		}
	}
	return byDivision;
};

// Only a game inside a division can be played among teams that are tied in it
export const divisionOrder = (
	teams: CollegeTeam[],
	standings: CollegeStanding[],
	games: PlayedGame[],
): Map<string, number[]> => {
	const rowOf = new Map(standings.map((row) => [row.ctid, row]));
	const divisions = new Map<string, CollegeStanding[]>();
	for (const team of teams) {
		const key = divisionKey(team);
		divisions.set(key, [...(divisions.get(key) ?? []), rowOf.get(team.ctid)!]);
	}
	const inside = gamesByDivision(teams, games);
	return new Map(
		[...divisions].map(([key, rows]) => [
			key,
			ordered(rows, inside.get(key) ?? []),
		]),
	);
};
