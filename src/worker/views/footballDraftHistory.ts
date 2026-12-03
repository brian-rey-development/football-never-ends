import { PLAYER } from "../../common/constants.ts";
import {
	type DraftHonors,
	type DraftStatus,
	type DraftedPlayer,
	stat,
} from "@fne/football";
import type { Player } from "../../common/types/player.ts";
import type { PlayerAward } from "../../common/types/awards.ts";
import {
	estimateOf,
	keyStatsOf,
	loadScouting,
} from "./footballMarket/index.ts";
import { careerTotals } from "./footballProfile/pool.ts";

const isWin = (award: PlayerAward, actAs: string) =>
	award.type === undefined &&
	award.numTeams === undefined &&
	award.actAs === actAs &&
	award.rank === 1;

const isFirstTeam = (award: PlayerAward) =>
	award.type === undefined &&
	award.numTeams !== undefined &&
	award.name === "All-League" &&
	award.rank === 1;

const count = (awards: PlayerAward[], test: (award: PlayerAward) => boolean) =>
	awards.filter(test).length;

const honorsOf = (awards: PlayerAward[]): DraftHonors => ({
	mvp: count(awards, (award) => isWin(award, "mvp")),
	roy: count(awards, (award) => isWin(award, "roy")),
	allLeague: count(awards, isFirstTeam),
	hof: awards.some((award) => award.type === "Inducted into the Hall of Fame"),
});

const statusOf = (p: Player): DraftStatus => {
	if (p.tid === PLAYER.RETIRED) {
		return { kind: "retired", year: p.retiredYear };
	}
	return p.tid >= 0 ? { kind: "active", tid: p.tid } : { kind: "freeAgent" };
};

const seasonsPlayed = (p: Player) =>
	new Set(
		p.stats
			.filter((row) => !row.playoffs && (row.gp ?? 0) > 0)
			.map((row) => row.season),
	).size;

const draftedOf = (p: Player): DraftedPlayer => {
	const { pos, ovr } = estimateOf(p);
	const totals = careerTotals(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		draftYear: p.draft.year,
		round: p.draft.round,
		pick: p.draft.pick,
		tid: p.draft.tid,
		originalTid: p.draft.originalTid,
		ageAtDraft: p.draft.year - p.born.year,
		status: statusOf(p),
		ovr: p.tid === PLAYER.RETIRED ? undefined : ovr,
		seasons: seasonsPlayed(p),
		gp: stat(totals, "gp"),
		av: Math.round(stat(totals, "av")),
		keyStats: keyStatsOf(totals),
		honors: honorsOf(p.awards),
	};
};

// Drafted players by draft slot. Undrafted players who made a roster are left out, since they have no slot
export const draftedClass = async (players: Player[]) => {
	await loadScouting();
	return players
		.filter((p) => p.draft.round >= 1)
		.map(draftedOf)
		.toSorted(
			(a, b) =>
				a.draftYear - b.draftYear || a.round - b.round || a.pick - b.pick,
		);
};
