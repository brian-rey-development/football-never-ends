import { copy, fill } from "../../copy.ts";
import { formatPlayerAwardName } from "../../../common/awards.ts";
import { getCols } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import type { InputAward } from "./awards.ts";

export type RacesView = View<"awardRaces">;
export type Candidate = InputAward["players"][number];

// A player this close to the top is still in the race, so the summary counts him
const CONTENDER_RANK = 5;

const SCORE = "score";

export const awardTitle = (award: InputAward) =>
	formatPlayerAwardName({
		name: award.name,
		numTeams: award.numTeams,
		rank: award.rank ?? 1,
		type: undefined,
	});

export const groupName = (
	award: InputAward,
	view: Pick<RacesView, "confs" | "divs">,
) => {
	const group = award.group;
	if (!group || group.type === "playoffSeries") {
		return undefined;
	}
	return group.type === "conf"
		? view.confs[group.cid]?.name
		: view.divs[group.did]?.name;
};

export const isTeamAward = (award: InputAward) => award.numTeams !== undefined;

// Football's OPOY uses its own formula, so a great quarterback can lead MVP and OPOY at once
export const sharesWithMvp = (award: InputAward) =>
	award.numTeams === undefined && award.opoyFormula !== undefined;

export const playerName = (p: Pick<Candidate, "firstName" | "lastName">) =>
	`${p.firstName} ${p.lastName}`;

export const scoreOf = (p: Candidate) =>
	p.opoyOverride ? undefined : p.currentStats.score;

const statValue = (p: Candidate, stat: string) =>
	(p.statOverrides as Record<string, number> | undefined)?.[stat] ??
	(p.currentStats as Record<string, number | string | undefined>)[stat];

// A player put first by a different formula has no comparable score
export const shownStat = (p: Candidate, stat: string) =>
	p.opoyOverride && stat === SCORE ? undefined : statValue(p, stat);

export const valueOf = (row: object, stat: string) =>
	Object.entries(row).find(([key]) => key === stat)?.[1];

export const recordText = (
	view: Pick<RacesView, "teams">,
	p: Pick<Candidate, "currentStats">,
) => {
	const t = view.teams[p.currentStats.tid];
	return t ? helpers.formatRecord(t.seasonAttrs) : undefined;
};

// The stats a most improved player is measured against come from the season before
export const previousStats = (
	p: Candidate,
	award: InputAward,
	season: number,
) =>
	p.stats.findLast((row) => {
		if (row.season !== season - 1) {
			return false;
		}
		const expected =
			award.statRange === "playoffs"
				? true
				: award.statRange === "combined"
					? "combined"
					: false;
		return row.playoffs === expected;
	});

// keyStats is already a sentence, other stats are joined with their short names
export const statsLine = (p: Candidate, stats: string[]) => {
	const shown = stats.filter((stat) => stat !== SCORE);
	if (shown.includes("keyStats")) {
		return String(statValue(p, "keyStats") ?? "");
	}
	return shown
		.map((stat) => {
			const value = statValue(p, stat);
			const title = getCols([`stat:${stat}`])[0]!.title;
			return value === undefined
				? undefined
				: `${helpers.roundStat(value as number, stat)} ${title}`;
		})
		.filter(Boolean)
		.join(", ");
};

export const pickText = (p: Candidate, season: number) => {
	if (p.draft.round <= 0) {
		return copy.league.shared.undrafted;
	}
	const pick = fill(copy.league.shared.roundPick, {
		round: p.draft.round,
		pick: p.draft.pick,
	});
	return p.draft.year === season - 1
		? pick
		: fill(copy.awardRaces.pickWithYear, { pick, year: p.draft.year });
};

type Placement = { award: string; rank: number };

const userPlacements = (awards: InputAward[], userTid: number) =>
	awards
		.filter((award) => !isTeamAward(award))
		.flatMap((award): Placement[] => {
			const rank = award.players.findIndex(
				(p) => p.currentStats.tid === userTid,
			);
			return rank >= 0 && rank < CONTENDER_RANK
				? [{ award: award.name, rank: rank + 1 }]
				: [];
		});

const teamSelections = (awards: InputAward[], userTid: number) =>
	awards
		.filter(isTeamAward)
		.flatMap((award) => award.players)
		.filter((p) => p.currentStats.tid === userTid).length;

const leadOf = (award: InputAward) => {
	const [first, second] = award.players.map(scoreOf);
	return first === undefined || second === undefined
		? undefined
		: first - second;
};

// How far a candidate trails the race leader, undefined where the leader's score is not comparable
export const gapToLeader = (award: InputAward, p: Candidate) => {
	const top = award.players[0];
	const [lead, own] = [top && scoreOf(top), scoreOf(p)];
	return lead === undefined || own === undefined ? undefined : lead - own;
};

// The race with the smallest lead is the one a few good games can still flip
const closestFact = (awards: InputAward[]): DetailPair => {
	const close = awards
		.filter((award) => !isTeamAward(award))
		.map((award) => ({ award, lead: leadOf(award) }))
		.filter((race) => race.lead !== undefined)
		.toSorted((a, b) => a.lead! - b.lead!)[0];
	return {
		label: copy.awardRaces.summary.closestRace,
		value: close
			? fill(copy.awardRaces.summary.closestValue, {
					award: close.award.name,
					name: playerName(close.award.players[0]!),
					lead: close.lead!.toFixed(1),
				})
			: copy.league.shared.noneYet,
	};
};

const contendersFact = (placements: Placement[]): DetailPair => {
	const best = placements.toSorted((a, b) => a.rank - b.rank)[0];
	return {
		label: copy.awardRaces.summary.yourContenders,
		value: best
			? fill(copy.awardRaces.summary.contendersBest, {
					count: placements.length,
					ordinal: helpers.ordinal(best.rank),
					award: best.award,
				})
			: fill(copy.awardRaces.summary.noneInTop, { count: CONTENDER_RANK }),
	};
};

export const summaryFacts = (
	awards: InputAward[],
	userTid: number,
): DetailPair[] => {
	const facts = [
		contendersFact(userPlacements(awards, userTid)),
		closestFact(awards),
	];
	return awards.some(isTeamAward)
		? [
				...facts,
				{
					label: copy.awardRaces.summary.allLeaguePicks,
					value: teamSelections(awards, userTid),
				},
			]
		: facts;
};
