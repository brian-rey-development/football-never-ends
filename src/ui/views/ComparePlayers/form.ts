import type { View } from "@fne/contract";
import { range } from "../../../common/utils.ts";
import type { PlayerInfoForName } from "../CustomizePlayer/RelativesForm.tsx";
import { dropdownKeys, type SeasonType } from "../../../common/dropdownKeys.ts";

export type PlayerInfo = {
	season: number | "career";
	p: PlayerInfoForName;
	playoffs: SeasonType;
};

export type Season = PlayerInfo["season"];

export const MIN_PLAYERS = 2;

export const infosOf = (players: View<"comparePlayers">["players"]) =>
	players.map((info): PlayerInfo => ({
		season: info.season,
		p: {
			pid: info.p.pid,
			firstName: info.p.firstName,
			lastName: info.p.lastName,
			firstSeason: info.firstSeason,
			lastSeason: info.lastSeason,
		},
		playoffs: info.playoffs,
	}));

const seasonWithin = (p: PlayerInfoForName, season: Season): Season =>
	season === "career" || (season >= p.firstSeason && season <= p.lastSeason)
		? season
		: p.firstSeason;

export const replaceAt = (
	infos: PlayerInfo[],
	i: number,
	change: Partial<PlayerInfo>,
) => infos.map((info, j) => (j === i ? { ...info, ...change } : info));

export const withPlayer = (
	infos: PlayerInfo[],
	i: number,
	p: PlayerInfoForName,
) => replaceAt(infos, i, { p, season: seasonWithin(p, infos[i]!.season) });

// One player on career means every player is, and leaving career moves everyone onto the chosen season or their first one
export const withSeason = (infos: PlayerInfo[], i: number, season: Season) =>
	replaceAt(infos, i, { season }).map((info) =>
		season === "career"
			? { ...info, season }
			: info.season === "career"
				? { ...info, season: seasonWithin(info.p, season) }
				: info,
	);

export const appended = (
	infos: PlayerInfo[],
	available: PlayerInfoForName[],
) => {
	const p = available.find((a) => !infos.some((info) => info.p.pid === a.pid));
	if (!p) {
		return infos;
	}
	const last = infos.at(-1);
	return [
		...infos,
		{
			p,
			season: last ? seasonWithin(p, last.season) : p.firstSeason,
			playoffs: last?.playoffs ?? "regularSeason",
		},
	];
};

export const seasonsOf = (p: PlayerInfoForName) =>
	range(p.firstSeason, p.lastSeason + 1);

export const seasonTypeOf = (value: string): SeasonType | undefined =>
	dropdownKeys.playoffsCombined.find((key) => key === value);
