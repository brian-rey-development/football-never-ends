import { last } from "@fne/kernel";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import { choice } from "../../../common/random.ts";
import type { Player } from "../../../common/types/player.ts";
import type { EngineChoice } from "./types.ts";

// Each unit and how many of its men are on the field
const UNITS = [
	{ id: "quarterback", positions: ["QB"], starters: 1 },
	{ id: "backs", positions: ["RB"], starters: 2 },
	{ id: "receivers", positions: ["WR", "TE"], starters: 4 },
	{ id: "offensiveLine", positions: ["T", "G", "C", "OL"], starters: 5 },
	{ id: "defensiveLine", positions: ["DE", "DT", "DL"], starters: 4 },
	{ id: "linebackers", positions: ["LB"], starters: 3 },
	{ id: "secondary", positions: ["CB", "S", "DB"], starters: 5 },
	{ id: "kicking", positions: ["K", "P"], starters: 2 },
] as const;

const WATCHED: readonly (readonly string[])[] = [
	["QB"],
	["RB", "WR", "TE"],
	["DE", "DT", "DL", "LB", "CB", "S", "DB"],
];

const available = (players: readonly Player[], healed: boolean) =>
	players.filter((p) => healed || !p.injury?.gamesRemaining);

const bestAt = (players: readonly Player[], positions: readonly string[]) =>
	players
		.filter((p) => positions.includes(last(p.ratings).pos))
		.toSorted((a, b) => last(b.ratings).ovr - last(a.ratings).ovr);

export const unitRatings = (players: readonly Player[], healed: boolean) => {
	const fit = available(players, healed);
	return UNITS.map(({ id, positions, starters }) => {
		const men = bestAt(fit, positions).slice(0, starters);
		const total = men.reduce((sum, p) => sum + last(p.ratings).ovr, 0);
		return {
			id,
			ovr: men.length ? Math.round(total / men.length) : undefined,
		};
	});
};

export const playersToWatch = (players: readonly Player[], healed: boolean) => {
	const fit = available(players, healed);
	return WATCHED.flatMap((positions) => bestAt(fit, positions).slice(0, 1));
};

export type PlayMode = "sim" | "watch" | "coach";

const COACH = { team: 0, side: "both" } as const;

export const modeOf = ({ kind, calls }: EngineChoice): PlayMode => {
	if (kind !== "field") {
		return "sim";
	}
	return calls && calls.side !== "watch" ? "coach" : "watch";
};

// Quick sim leaves the coaching choice alone, so coming back to it finds it as it was
export const withMode = (
	engine: EngineChoice,
	mode: PlayMode,
): EngineChoice => {
	if (mode === "sim") {
		return { ...engine, kind: "sampled" };
	}
	const calls = engine.calls ?? COACH;
	const side =
		mode === "watch" ? "watch" : calls.side === "watch" ? "both" : calls.side;
	return { ...engine, kind: "field", calls: { ...calls, side } };
};

export type TidInput = number | "random" | undefined;

export const pickTeam = (
	newTeams: ExhibitionTeam[],
	tidInput: TidInput,
	prevTeam: ExhibitionTeam | undefined,
	// The team the other side already has from this league and season
	taken?: number,
) => {
	if (tidInput === "random") {
		const free = newTeams.filter((t) => t.tid !== taken);
		return choice(free.length ? free : newTeams);
	}

	let newTeam;
	if (typeof tidInput === "number") {
		newTeam = newTeams.find((t) => t.tid === tidInput);
	}
	if (!newTeam) {
		newTeam =
			newTeams.find((t) => t.abbrev === prevTeam?.abbrev) ??
			newTeams.find((t) => t.region === prevTeam?.region) ??
			newTeams[0]!;
	}
	return newTeam;
};
