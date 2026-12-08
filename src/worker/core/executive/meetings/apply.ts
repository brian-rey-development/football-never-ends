import { MAX_LEVEL } from "@fne/football";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { toUI } from "../../../util/toUI.ts";
import { capMoodDelta, FOOTBALL_MOOD_CAP } from "../owner/moodDeltas.ts";
import { planTermFor } from "../owner/plan.ts";
import type { MeetingEffect } from "./effects.ts";
import { updateExecutive } from "../kernel/store.ts";
import { isOc } from "../kernel/roles.ts";
import { openTenureOn } from "../kernel/tenure.ts";

const DEFAULT_INTENSITY = "normal";

const raiseBudget = async (
	effect: Extract<MeetingEffect, { kind: "budget" }>,
) => {
	const team = await idb.cache.teams.get(g.get("userTid"));
	if (team === undefined) {
		return;
	}
	const level = Math.min(
		MAX_LEVEL,
		team.budget[effect.expense] + effect.levels,
	);
	await idb.cache.teams.put({
		...team,
		budget: { ...team.budget, [effect.expense]: level },
	});
	await toUI("realtimeUpdate", [["teamFinances"]]);
};

const nudgeOwnerMood = async (amount: number) => {
	const row = await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		g.get("userTid"),
		g.get("season"),
	]);
	if (row === undefined) {
		return;
	}
	const mood = row.ownerMood ?? { money: 0, playoffs: 0, wins: 0 };
	await idb.cache.teamSeasons.put({
		...row,
		ownerMood: {
			...mood,
			wins: mood.wins + capMoodDelta(mood.wins, amount, FOOTBALL_MOOD_CAP),
		},
	});
};

const setFocus = async (
	effect: Extract<MeetingEffect, { kind: "training" }>,
) => {
	const team = await idb.cache.teams.get(g.get("userTid"));
	if (team === undefined) {
		return;
	}
	await idb.cache.teams.put({
		...team,
		training: {
			focus: effect.focus,
			intensity: team.training?.intensity ?? DEFAULT_INTENSITY,
		},
	});
};

const recordPlan = async (effect: Extract<MeetingEffect, { kind: "plan" }>) => {
	const season = g.get("season");
	const row = await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		g.get("userTid"),
		season,
	]);
	if (row !== undefined) {
		const ownerPlanTerm = planTermFor(effect.direction, season, g.get("phase"));
		await idb.cache.teamSeasons.put({ ...row, ownerPlanTerm });
	}
};

// The offense is the coordinator's to run, so the switch the head coach agreed to reaches them too
const switchOffense = async (
	effect: Extract<MeetingEffect, { kind: "scheme" }>,
) => {
	const oc = (await idb.cache.executives.getAll())
		.filter(isOc)
		.find((p) => openTenureOn(p, g.get("userTid")) !== undefined);
	if (oc) {
		await updateExecutive(oc.eid, (fresh) =>
			isOc(fresh) ? { ...fresh, scheme: effect.offense } : undefined,
		);
	}
};

// The effects that live outside the person's own record
export const applyTeamEffect = (
	effect: MeetingEffect | undefined,
): Promise<void> => {
	switch (effect?.kind) {
		case "budget":
			return raiseBudget(effect);
		case "ownerMood":
			return nudgeOwnerMood(effect.amount);
		case "training":
			return setFocus(effect);
		case "plan":
			return recordPlan(effect);
		case "scheme":
			return switchOffense(effect);
		default:
			return Promise.resolve();
	}
};
