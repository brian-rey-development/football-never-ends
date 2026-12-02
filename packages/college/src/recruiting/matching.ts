import { realGaussWith, type Rng } from "@fne/kernel";
import type { CollegeTeam } from "../types.ts";
import { FAMILIES } from "./families.ts";
import {
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
} from "../roster/positionPlan.ts";
import type { Recruit } from "./recruits.ts";
import { groupOf } from "./regime.ts";

type Slots = Record<PlanPosition, number>;

// First values. A recruit weighs the name of the program most, then how well the staff uses his position, then playing time and staying near home.
const PRESTIGE_WEIGHT = 1;
const NEED_WEIGHT = 0.4;
const FIT_WEIGHT = 0.6;
const REGION_WEIGHT = 0.3;
const NOISE = 0.35;
// A staff has good and bad years on the trail. Noise drawn for each recruit alone averages out over a class and would make classes follow prestige almost exactly.
const CLASS_SHOCK = 0.2;
const MAX_PRESTIGE = 100;

const homeState = (recruit: Recruit) => recruit.row.born.loc.split(",")[0];

export const fit = (team: CollegeTeam, pos: PlanPosition) => {
	const weight = FAMILIES[team.regime.family].recruitWeights[pos] ?? 1;
	return weight * team.regime.emphasis[groupOf(pos)] - 1;
};

type Offer = { team: CollegeTeam; shock: number };

const utility = (
	rng: Rng,
	recruit: Recruit,
	{ team, shock }: Offer,
	open: number,
) =>
	shock +
	(PRESTIGE_WEIGHT * team.prestige) / MAX_PRESTIGE +
	(NEED_WEIGHT * open) / POSITION_PLAN[recruit.pos] +
	FIT_WEIGHT * fit(team, recruit.pos) +
	(homeState(recruit) === team.state ? REGION_WEIGHT : 0) +
	realGaussWith(rng, 0, NOISE);

const copySlots = (openSlots: Map<number, Slots>) =>
	new Map([...openSlots].map(([ctid, slots]) => [ctid, { ...slots }]));

const openAt = (
	slots: Map<number, Slots>,
	team: CollegeTeam,
	pos: PlanPosition,
) => slots.get(team.ctid)?.[pos] ?? 0;

const choose = (
	rng: Rng,
	recruit: Recruit,
	programs: Offer[],
	slots: Map<number, Slots>,
) => {
	const offers = programs.filter(
		({ team }) => openAt(slots, team, recruit.pos) > 0,
	);
	if (offers.length === 0) {
		throw new Error(`No program has an open slot at ${recruit.pos}`);
	}
	const values = offers.map((offer) =>
		utility(rng, recruit, offer, openAt(slots, offer.team, recruit.pos)),
	);
	return offers[values.indexOf(Math.max(...values))]!.team;
};

const sign = (
	recruit: Recruit,
	team: CollegeTeam,
	slots: Map<number, Slots>,
) => {
	slots.get(team.ctid)![recruit.pos] -= 1;
	recruit.row.college = team.name;
	recruit.row.collegeCareer!.ctid = team.ctid;
};

// The best recruits choose first
export const matchRecruits = (
	rng: Rng,
	recruits: Recruit[],
	teams: CollegeTeam[],
	openSlots: Map<number, Slots>,
): Map<number, Recruit[]> => {
	const slots = copySlots(openSlots);
	const classes = new Map<number, Recruit[]>(teams.map((t) => [t.ctid, []]));
	const programs = teams.map((team) => ({
		team,
		shock: realGaussWith(rng, 0, CLASS_SHOCK),
	}));
	for (const recruit of [...recruits].sort((a, b) => b.grade - a.grade)) {
		const team = choose(rng, recruit, programs, slots);
		sign(recruit, team, slots);
		classes.get(team.ctid)!.push(recruit);
	}
	return classes;
};

export const emptySlots = (): Slots =>
	Object.fromEntries(PLAN_POSITIONS.map((pos) => [pos, 0])) as Slots;
