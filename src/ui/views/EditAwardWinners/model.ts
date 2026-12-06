import type { View } from "@fne/contract";
import { POSITIONS } from "@fne/football";
import { showStatsByType } from "../../../common/awards.ts";
import { TEAM_AWARD_INFO } from "../../../common/constants.ts";
import type {
	AwardInfoIndividual,
	AwardInfoTeam,
} from "../../../common/types/awards.ts";

type Awards = View<"editAwardWinners">["awards"];

export type Award = AwardInfoIndividual | AwardInfoTeam;

export type MyPlayer = View<"editAwardWinners">["players"][number];

export type Winner =
	| undefined
	| (AwardInfoIndividual["winner"][number] & { pos?: undefined })
	| AwardInfoTeam["winner"][number][number];

export type AwardRef =
	| { award: AwardInfoIndividual; teamIndex: undefined }
	| { award: AwardInfoTeam; teamIndex: number };

export type SetWinnerArgs = AwardRef & {
	p: MyPlayer | undefined;
	playerIndex: number;
	tid: number;
	pos: string | undefined;
};

export const refOf = (award: Award, teamIndex: number | undefined): AwardRef =>
	award.numTeams === undefined
		? { award, teamIndex: undefined }
		: { award, teamIndex: teamIndex ?? 0 };

export const statsOf = (award: Award) => {
	const stats = showStatsByType[award.showStats];
	if (!stats) {
		throw new Error("Invalid showStats");
	}
	return stats;
};

export const winnersOf = ({ award, teamIndex }: AwardRef): Winner[] =>
	teamIndex === undefined ? award.winner : (award.winner[teamIndex] ?? []);

const replaceAward = (awards: Awards, prev: Award, next: Award): Awards =>
	awards.map((award) => (award === prev ? next : award));

export const addWinner = (awards: Awards, ref: AwardRef): Awards => {
	const { award, teamIndex } = ref;
	if (teamIndex === undefined) {
		return replaceAward(awards, award, {
			...award,
			winner: [...award.winner, {}],
		});
	}
	const entry: { pos?: string } = TEAM_AWARD_INFO.byPos
		? { pos: POSITIONS[0] }
		: {};
	const winner = award.winner.map((team, i) =>
		i === teamIndex ? [...team, entry] : team,
	);
	return replaceAward(awards, award, { ...award, winner });
};

const playoffSeriesOverrides = (
	award: AwardInfoIndividual,
	p: MyPlayer,
): AwardInfoIndividual["winner"][number]["statOverrides"] => {
	const currentStats = p.currentStats[award.statRange ?? "regularSeason"];
	if (currentStats === undefined) {
		return undefined;
	}
	// Computing the score would add complexity for no gain
	const overrides: NonNullable<
		AwardInfoIndividual["winner"][number]["statOverrides"]
	> = { score: 0 };
	for (const stat of statsOf(award)) {
		if (currentStats[stat] !== undefined) {
			overrides[stat] = currentStats[stat];
		}
	}
	return overrides;
};

const newIndividualRow = (
	award: AwardInfoIndividual,
	p: MyPlayer,
	tid: number,
): AwardInfoIndividual["winner"][number] => {
	const row: AwardInfoIndividual["winner"][number] = { pid: p.pid, tid };
	if (award.group?.type === "playoffSeries") {
		const statOverrides = playoffSeriesOverrides(award, p);
		if (statOverrides) {
			row.statOverrides = statOverrides;
		}
	}
	return row;
};

// A player already winning elsewhere in the award moves here, and the old slot empties. Reusing that entry keeps its statOverrides, which a playoff series award needs once its box scores are gone
const setIndividualWinner = ({
	award,
	p,
	playerIndex,
	tid,
}: SetWinnerArgs & { award: AwardInfoIndividual }): AwardInfoIndividual => {
	const duplicate = award.winner.find(
		(w, i) => i !== playerIndex && w && w.pid === p?.pid,
	);
	const winner = award.winner.map((w, i) => {
		if (w && w === duplicate) {
			return {};
		}
		if (i !== playerIndex) {
			return w;
		}
		if (!p) {
			return {};
		}
		return duplicate ?? newIndividualRow(award, p, tid);
	});
	return { ...award, winner };
};

const findTeamDuplicate = (
	award: AwardInfoTeam,
	teamIndex: number,
	playerIndex: number,
	pid: number | undefined,
) => {
	for (const [i, team] of award.winner.entries()) {
		const found = team.find(
			(w, j) => (i !== teamIndex || j !== playerIndex) && w.pid === pid,
		);
		if (found) {
			return found;
		}
	}
	return undefined;
};

const setTeamWinner = ({
	award,
	teamIndex,
	p,
	playerIndex,
	tid,
	pos,
}: SetWinnerArgs & {
	award: AwardInfoTeam;
	teamIndex: number;
}): AwardInfoTeam => {
	const duplicate = findTeamDuplicate(award, teamIndex, playerIndex, p?.pid);
	const winner = award.winner.map((team, i) =>
		team.map((w, j) => {
			const base: { pos?: string } = pos !== undefined ? { pos } : {};
			if (w === duplicate) {
				return base;
			}
			if (i !== teamIndex || j !== playerIndex) {
				return w;
			}
			if (!p) {
				return base;
			}
			return duplicate
				? { ...duplicate, ...base }
				: { ...base, pid: p.pid, tid };
		}),
	);
	return { ...award, winner };
};

export const setWinner = (awards: Awards, args: SetWinnerArgs): Awards =>
	replaceAward(
		awards,
		args.award,
		args.teamIndex === undefined
			? setIndividualWinner({ ...args, award: args.award })
			: setTeamWinner({
					...args,
					award: args.award,
					teamIndex: args.teamIndex,
				}),
	);
