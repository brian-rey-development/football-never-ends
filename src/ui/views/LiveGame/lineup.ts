import type { ViewLineup } from "@fne/field3d";
import type { TeamNum } from "@fne/football";

type Player = Record<string, unknown>;
type Roster = readonly { players: readonly Player[] }[];

const PER_SIDE = 11;

const lastName = (name: unknown) =>
	String(name ?? "")
		.split(" ")
		.at(-1) ?? "";

const dressed = (player: Player | undefined, team: TeamNum) => ({
	team,
	num: Number(player?.jerseyNumber ?? 0),
	last: lastName(player?.name).toUpperCase(),
	pos: String(player?.pos ?? ""),
});

const other = (team: TeamNum): TeamNum => (team === 0 ? 1 : 0);

export const lineupOf = (
	track: { offense: readonly number[]; defense: readonly number[] },
	offense: TeamNum,
	teams: Roster,
): ViewLineup => {
	const byPid = new Map(
		teams.flatMap((t) => t.players.map((p) => [p.pid as number, p])),
	);
	return [...track.offense, ...track.defense].map((pid, i) =>
		dressed(byPid.get(pid), i < PER_SIDE ? offense : other(offense)),
	);
};

const LINE = ["T", "G", "C", "OL"];
const FRONT = ["DE", "DT", "DL", "LB"];
const BACKFIELD = ["CB", "DB", "S"];

// Who can fill each place on the field, best fit first, in the order the field numbers its places
const OFFENSE = [
	["QB"],
	["RB"],
	["WR"],
	["WR"],
	["WR", "TE", "RB"],
	["TE", "WR"],
	["T", ...LINE],
	["G", ...LINE],
	["C", ...LINE],
	["G", ...LINE],
	["T", ...LINE],
];
const DEFENSE = [
	["DE", ...FRONT],
	["DT", ...FRONT],
	["DT", ...FRONT],
	["DE", ...FRONT],
	["LB"],
	["LB"],
	BACKFIELD,
	BACKFIELD,
	BACKFIELD,
	["S", ...BACKFIELD],
	["S", ...BACKFIELD],
];

// Rosters are listed best first, so the first man left at a position starts there
export const starters = (places: string[][], players: readonly Player[]) => {
	const left = [...players];
	return places.map((wanted) => {
		const found = wanted
			.map((pos) => left.findIndex((p) => p.pos === pos))
			.find((at) => at >= 0);
		return left.splice(found ?? 0, 1)[0];
	});
};

// The teams as they come out, before any snap has said who is on the field
export const openingLineup = (offense: TeamNum, teams: Roster): ViewLineup => {
	const defense = other(offense);
	return [
		...starters(OFFENSE, teams[offense]!.players).map((p) =>
			dressed(p, offense),
		),
		...starters(DEFENSE, teams[defense]!.players).map((p) =>
			dressed(p, defense),
		),
	];
};
