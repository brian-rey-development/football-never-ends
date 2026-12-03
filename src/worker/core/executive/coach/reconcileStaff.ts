import type {
	Executive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { fillCoachVacancies } from "./market.ts";
import { loadMarket } from "./marketContext.ts";
import { loadBios } from "../text/bios.ts";
import { isCoach, isOwner } from "../kernel/roles.ts";
import {
	generateOwners,
	takenNames,
	type StaffInput,
} from "../staff/generate.ts";
import { planStaff } from "../staff/plan.ts";

export type StaffOptions = {
	// Runs the coach market even with no vacancy, so the pool is kept between its bounds
	refreshPool?: boolean;
	// Hires for a user's team that is waiting for its coach
	fillUserVacancies?: boolean;
};

const nextEid = (people: readonly Executive[]) =>
	Math.max(0, ...people.map((p) => p.eid)) + 1;

const staffInput = async (
	people: readonly Executive[],
	at: TenureMark,
	founding: boolean,
): Promise<StaffInput> => {
	const leagueGender = g.get("gender");
	return {
		seed: g.get("scoutingSeed"),
		at,
		bios: await loadBios(leagueGender),
		leagueGender,
		firstEid: nextEid(people),
		taken: takenNames(people),
		founding,
	};
};

// Gives every active team an owner and a head coach and lets go of the ones whose team left. Runs on the executive write queue, inside the GM reconcile.
export const reconcileStaff = async (
	at: TenureMark,
	options: StaffOptions = {},
) => {
	const people = await idb.cache.executives.getAll();
	const plan = planStaff({
		people,
		teams: await idb.cache.teams.getAll(),
		at,
		userTids: g.get("userTids"),
		spectator: g.get("spectator"),
		fillUserVacancies: options.fillUserVacancies ?? false,
	});
	if (plan.closed.length > 0) {
		await idb.cache.executives.putAll(plan.closed);
	}
	const idle = plan.ownerTids.length === 0 && plan.coachTids.length === 0;
	if (idle && !options.refreshPool) {
		return;
	}
	const owners = people.filter(isOwner);
	const coaches = people.filter(isCoach);
	const founding = owners.length === 0 && coaches.length === 0;
	const input = await staffInput(people, at, founding);
	const newOwners = generateOwners(input, plan.ownerTids, owners);
	input.firstEid += newOwners.length;
	const market = founding
		? undefined
		: await loadMarket(people, plan.coachTids, at);
	const hiring = fillCoachVacancies(input, plan.coachTids, coaches, market);
	const added = [...newOwners, ...hiring.created];
	if (added.length > 0) {
		await idb.cache.executives.addAll(added);
	}
	if (hiring.moved.length > 0) {
		await idb.cache.executives.putAll(hiring.moved);
	}
	for (const eid of hiring.removed) {
		await idb.cache.executives.delete(eid);
	}
};
