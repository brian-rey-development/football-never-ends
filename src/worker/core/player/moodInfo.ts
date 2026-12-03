import { clamp, last } from "@fne/kernel";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { idb } from "../../db/idb.ts";
import moodComponents from "./moodComponents.ts";
import { getConsensusValue } from "./teamPerception.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import type { MoodComponents, Player } from "../../../common/types/player.ts";
import { uniformSeed } from "../../../common/random.ts";

const hasActiveNegotiation = async (tid: number, pid: number) => {
	return (await idb.cache.negotiations.getAll()).some(
		(negotiation) => negotiation.tid === tid && negotiation.pid === pid,
	);
};

const MAX_RESIGNING_VALUE_DIFF = 4;

const isRelevantForExpansion = (
	p: Player,
	contractExp: number,
	phase: number,
	season: number,
) =>
	(contractExp === season &&
		phase >= PHASE.PLAYOFFS &&
		phase <= PHASE.RESIGN_PLAYERS) ||
	(phase === PHASE.RESIGN_PLAYERS && p.tid === PLAYER.FREE_AGENT);

const isFirstSeasonAfterExpansion = async (
	p: Player,
	tid: number,
	contractExp: number,
	phase: number,
	season: number,
) => {
	if (!isRelevantForExpansion(p, contractExp, phase, season)) {
		return false;
	}
	const t = await idb.cache.teams.get(tid);
	return (
		!!t &&
		t.firstSeasonAfterExpansion !== undefined &&
		t.firstSeasonAfterExpansion - 1 === season
	);
};

const sumMoodComponents = (components: MoodComponents) => {
	let sumComponents = 0;
	for (const key of helpers.keys(components)) {
		if (key === "custom") {
			for (const row of components.custom!) {
				sumComponents += row.amount;
			}
		} else {
			sumComponents += components[key];
		}
	}
	return sumComponents;
};

// It's annoying to root against your player improving, but you do that for very good players sometimes. This prevents that from happening by capping valueDiff, but only when you're re-signing your own player
const getValueDiff = async (p: Player, tid: number, resigning: boolean) => {
	let valueDiff = (getConsensusValue(p) - 85) / 2;

	if (valueDiff > MAX_RESIGNING_VALUE_DIFF) {
		// Is player really re-signing? Otherwise do nothing.
		if (
			p.tid === tid ||
			(resigning &&
				p.tid === PLAYER.FREE_AGENT &&
				(await hasActiveNegotiation(tid, p.pid)))
		) {
			valueDiff = MAX_RESIGNING_VALUE_DIFF;
		}
	}
	return valueDiff;
};

const getMoodContractAmount = (
	baseAmount: number,
	components: MoodComponents,
	sumComponents: number,
) => {
	let contractAmount = baseAmount;

	// Up to 50% penalty for bad mood, except if this is a rookie contract
	const autoRookieContract =
		components.rookieContract > 0 && g.get("draftPickAutoContract");
	if (!autoRookieContract && contractAmount > g.get("minContract")) {
		contractAmount *= clamp(1 + (0.5 * -sumComponents) / 10, 1, 1.5);
	}

	return clamp(
		helpers.roundContract(contractAmount),
		g.get("minContract"),
		g.get("maxContract"),
	);
};

// Outside the willingness checks so it plays nice with any branch
const refusesDueToChallenge = (contractAmount: number, resigning: boolean) =>
	g.get("challengeNoFreeAgents") &&
	!resigning &&
	contractAmount * 0.99 > g.get("minContract");

type WillingnessInput = {
	p: Player;
	tid: number;
	components: MoodComponents;
	contractAmount: number;
	sumAndStuff: number;
	rookie: boolean;
	firstSeasonAfterExpansionOverride: boolean;
};

const isAlwaysWilling = (input: WillingnessInput) =>
	!g.get("playersRefuseToNegotiate") ||
	input.rookie ||
	input.firstSeasonAfterExpansionOverride ||
	(input.contractAmount === g.get("minContract") &&
		input.p.tid === PLAYER.FREE_AGENT) ||
	(input.components.rookieContract > 0 && !g.get("rookiesCanRefuse"));

const willingnessSeed = (p: Player, tid: number) =>
	tid +
	p.pid +
	p.stats.length +
	last(p.ratings).ovr +
	(p.stats.at(-1)?.min ?? 0);

const getWillingness = (input: WillingnessInput) => {
	if (isAlwaysWilling(input)) {
		return { probWilling: 1, willing: true };
	}

	// Decrease that 0.7 to make players less likely to be at extremes (1% or 99%) in mood
	const probWilling = 1 / (1 + Math.exp(-0.7 * input.sumAndStuff));
	const rand = uniformSeed(willingnessSeed(input.p, input.tid));
	return { probWilling, willing: rand < probWilling };
};

const isRookie = (p: Player, phase: number, season: number) =>
	phase >= PHASE.DRAFT &&
	phase <= PHASE.RESIGN_PLAYERS &&
	p.draft.year === season;

const getSituation = async (p: Player, tid: number, contractExp: number) => {
	const phase = g.get("phase");
	const season = g.get("season");

	return {
		resigning: phase === PHASE.RESIGN_PLAYERS,
		rookie: isRookie(p, phase, season),
		firstSeasonAfterExpansionOverride: await isFirstSeasonAfterExpansion(
			p,
			tid,
			contractExp,
			phase,
			season,
		),
	};
};

// Add some based on how long free agency has lasted and how good/bad the player is
const getSumAndStuff = async (
	p: Player,
	tid: number,
	sumComponents: number,
	resigning: boolean,
) => {
	let sumAndStuff = sumComponents - 0.5;
	if (p.tid === PLAYER.FREE_AGENT) {
		sumAndStuff += clamp(p.numDaysFreeAgent, 0, 30) / 3;
	}

	const valueDiff = await getValueDiff(p, tid, resigning);
	sumAndStuff -= valueDiff > 0 ? Math.sqrt(valueDiff) : valueDiff;

	// More AI players testing free agency
	if (!g.get("userTids").includes(tid)) {
		sumAndStuff -= 3;
	}
	return sumAndStuff;
};

export type MoodOverrides = { contractAmount?: number };

type Contract = ReturnType<typeof getContractSummaryOrThrow>;

const assessMood = async (
	p: Player,
	tid: number,
	components: MoodComponents,
	contract: Contract,
	overrides: MoodOverrides,
) => {
	const situation = await getSituation(p, tid, contract.exp);
	const { resigning } = situation;
	const sum = sumMoodComponents(components);
	const sumAndStuff = await getSumAndStuff(p, tid, sum, resigning);
	const baseAmount = overrides.contractAmount ?? contract.amount;
	const contractAmount = getMoodContractAmount(baseAmount, components, sum);
	return { ...situation, sumAndStuff, contractAmount };
};

const resolveWillingness = (
	input: WillingnessInput & { resigning: boolean },
) => {
	const { probWilling, willing } = getWillingness(input);
	const refuses = refusesDueToChallenge(input.contractAmount, input.resigning);
	return { probWilling, willing: willing && !refuses };
};

const moodInfo = async (
	p: Player,
	tid: number,
	overrides: MoodOverrides = {},
) => {
	const components = await moodComponents(p, tid);

	// What he's asking for, or his current contract if he's not asking for anything
	const contract = getContractSummaryOrThrow(p);
	const mood = await assessMood(p, tid, components, contract, overrides);
	const willingness = resolveWillingness({ ...mood, p, tid, components });

	return {
		components,
		traits: g.get("playerMoodTraits") ? p.moodTraits : [],
		...willingness,
		contractAmount: mood.contractAmount,
	};
};

export default moodInfo;
