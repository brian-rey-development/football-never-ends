import type {
	Executive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { fillCoachVacancies } from "./market.ts";
import { loadMarket } from "./marketContext.ts";
import { loadBios } from "../text/bios.ts";
import { nextCoordinatorEid, nextEid } from "../kernel/eids.ts";
import { isCoach, isCoordinator, isOwner } from "../kernel/roles.ts";
import { generateCoordinators } from "../staff/coordinators.ts";
import {
	generateOwners,
	takenNames,
	type StaffInput,
} from "../staff/generate.ts";
import { planCoordinators, planStaff } from "../staff/plan.ts";

export type StaffOptions = {
	// Runs the coach market even with no vacancy, so the pool is kept between its bounds
	refreshPool?: boolean;
	// Hires for a user's team that is waiting for its coach
	fillUserVacancies?: boolean;
};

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

const hireCoordinators = async (
	people: readonly Executive[],
	openings: Parameters<typeof generateCoordinators>[1],
	at: TenureMark,
) => {
	const input = await staffInput(people, at, false);
	const hired = generateCoordinators(
		{ ...input, firstEid: nextCoordinatorEid(people) },
		openings,
		people.filter(isCoordinator),
	);
	await idb.cache.executives.addAll(hired);
};

// Brings the coordinators in line with the head coaches as they are now: a pair leaves with its coach and the next coach brings a new one. Runs on the executive write queue.
export const reconcileCoordinators = async (
	at: TenureMark,
	{ founding = false } = {},
) => {
	const people = await idb.cache.executives.getAll();
	const plan = planCoordinators({
		people,
		teams: await idb.cache.teams.getAll(),
		at,
		founding,
	});
	if (plan.closed.length > 0) {
		await idb.cache.executives.putAll(plan.closed);
	}
	if (plan.openings.length > 0) {
		await hireCoordinators(people, plan.openings, at);
	}
};

// Returns whether this pass created the league's first staff
const reconcileOwnersAndCoaches = async (
	at: TenureMark,
	options: StaffOptions,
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
		return false;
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
	return founding;
};

// Gives every active team an owner, a head coach and two coordinators and lets go of the ones whose team left. Runs on the executive write queue, inside the GM reconcile.
export const reconcileStaff = async (
	at: TenureMark,
	options: StaffOptions = {},
) => {
	const founding = await reconcileOwnersAndCoaches(at, options);
	// After the head coaches, so the coordinators take the eids that follow theirs
	await reconcileCoordinators(at, { founding });
};
