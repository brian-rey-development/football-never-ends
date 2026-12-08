import type { TeamNum } from "@fne/football";
import { starters } from "../lineup.ts";
import type { Kick } from "./kick.ts";

type Player = Record<string, unknown>;
type Roster = readonly { players: readonly Player[] }[];

const ANY = ["TE", "LB", "S", "CB", "WR", "RB"];
const REST = Array.from({ length: 10 }, () => ANY);

// The man the play by play names stands first, and the other ten are drawn from the roster
const elevenWith = (
	players: readonly Player[],
	name: string | undefined,
	wanted: string[],
) => {
	const star =
		players.find((p) => p.name === name) ??
		starters([wanted], players)[0] ??
		players[0];
	const others = players.filter((p) => p !== star);
	return [star, ...starters(REST, others)].map((p) => p?.pid as number);
};

// Who is on the field for a kick. A place kick lists its holder before its kicker
export const kickMen = (kick: Kick, teams: Roster, offense: TeamNum) => {
	const defense = offense === 0 ? 1 : 0;
	const kicking = elevenWith(teams[offense]!.players, kick.kicker, ["K", "P"]);
	if (kick.type === "place") {
		[kicking[0], kicking[1]] = [kicking[1]!, kicking[0]!];
	}
	const returner = kick.type === "place" ? undefined : kick.returner;
	return {
		offense: kicking,
		defense: elevenWith(teams[defense]!.players, returner, ["WR", "CB"]),
	};
};
