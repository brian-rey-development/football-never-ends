import { ovr as ovrFunction } from "../players/ovr.ts";
import { SCOUTING_CONSTANTS } from "./constants.ts";
import type { PlayerRatings } from "../types.ts";
import { createErrorSource, getRowKey, type ErrorSource } from "./noise.ts";
import { memoizeEstimate, type EstimateContext } from "./estimateCache.ts";
import { getRowContext, getSdContext } from "./context.ts";
import { createContextCache } from "./contextCache.ts";
import { createGenerationLabel, getKnowledgeKey } from "./keys.ts";
import {
	estimateOvrs,
	estimatePots,
	getOvrNoiseVariance,
	getSlopes,
	getRange,
	type OvrNoise,
} from "./ovr.ts";
import { createPotErrors, type PotErrors } from "./pot.ts";
import { getPosterior, type Posterior } from "./posterior.ts";
import { asRecord, boundRating, getRatingKeys } from "./ratings.ts";
import { createRatingKnowledge } from "./timeline.ts";
import { createTimelineStore, type TimelineStore } from "./timelineStore.ts";
import { readReports } from "./reportReading.ts";
import {
	createLeanStore,
	getDepartment,
	type LeanStore,
} from "./departments.ts";
import {
	PUBLIC_TID,
	type Purpose,
	type EstimateOptions,
	type RatingsEstimate,
	type ScoutingPlayer,
	type SdContext,
} from "./types.ts";
import type { ScoutingWorld } from "./world.ts";

const { BIAS_SD } = SCOUTING_CONSTANTS;

// The truth, reported in the same shape as an estimate
export const exactEstimate = (row: PlayerRatings): RatingsEstimate => {
	const keys = getRatingKeys(row);
	const ratings: Record<string, number> = {};
	const sds: Record<string, number> = {};
	for (const key of keys) {
		ratings[key] = asRecord(row)[key]!;
		sds[key] = 0;
	}

	return {
		ratings,
		sds,
		ovr: row.ovr,
		pot: row.pot,
		potVisible: true,
		// Copies, so a caller changing them can't change the player's stored ratings
		ovrs: row.ovrs ? { ...row.ovrs } : undefined,
		pots: row.pots ? { ...row.pots } : undefined,
		ovrSd: 0,
		potSd: 0,
		ovrRange: [row.ovr, row.ovr],
		potRange: [row.pot, row.pot],
	};
};

type RatingValues = {
	ratings: Record<string, number>;

	// What the team shows as the sd of each rating, with the lean of its departments in it so an interval around the rating stays honest
	sds: Record<string, number>;

	// The two parts of a rating's sd that ovr combines differently, because the noise is independent from rating to rating and a department's lean is shared by the ratings it judges
	noiseSds: Record<string, number>;
	leanLoads: Record<string, number>;
};

// What the team shows as a rating's sd, with its departments' lean in it
const getShownSd = (variance: number, load: number) =>
	load === 0
		? Math.sqrt(variance)
		: Math.sqrt(variance + (load * BIAS_SD) ** 2);

// The caches an estimate reads through, which belong to the estimator that made it
export type EstimateCaches = { timelines: TimelineStore; leans: LeanStore };

const estimateRatingValues = (
	caches: EstimateCaches,
	row: PlayerRatings,
	keys: string[],
	context: SdContext,
	errors: ErrorSource,
): RatingValues => {
	const result: RatingValues = {
		ratings: {},
		sds: {},
		noiseSds: {},
		leanLoads: {},
	};
	const knowledge = createRatingKnowledge(caches.timelines, context);
	const lean = caches.leans.forContext(context);
	for (const key of keys) {
		const truth = asRecord(row)[key]!;
		const { variance, leanLoad: load } = knowledge(key);
		const leanError = load === 0 ? 0 : load * lean(getDepartment(key));
		const error = variance === 0 ? 0 : errors(key, variance) + leanError;
		result.sds[key] = getShownSd(variance, load);
		result.ratings[key] = variance === 0 ? truth : boundRating(truth + error);
		result.noiseSds[key] = Math.sqrt(variance);
		result.leanLoads[key] = load;
	}
	return result;
};

const getOvrNoise = (
	{ noiseSds, leanLoads }: RatingValues,
	estimatedRow: PlayerRatings,
): OvrNoise => {
	const slopes = getSlopes(estimatedRow, noiseSds);
	return {
		noiseSds,
		leanLoads,
		slopes,
		variance: getOvrNoiseVariance(slopes, noiseSds),
	};
};

const addPositionOvrs = (
	result: RatingsEstimate,
	row: PlayerRatings,
	estimatedRow: PlayerRatings,
	potErrors: PotErrors,
	posterior: Posterior,
	options: EstimateOptions,
) => {
	const ovrs = estimateOvrs(row, estimatedRow, posterior.ovrShift);
	if (!ovrs) {
		return;
	}
	result.ovrs = ovrs;
	if (options.pots !== false && result.potVisible) {
		result.pots = estimatePots(row, ovrs, potErrors, posterior.potShift);
	}
};

const addIntervals = (result: RatingsEstimate, posterior: Posterior) => {
	result.ovrSd = posterior.ovrSd;
	result.ovrRange = getRange(result.ovr, posterior.ovrSd);
	if (result.potVisible && posterior.potSd !== undefined) {
		result.potSd = posterior.potSd;
		result.potRange = getRange(result.pot, posterior.potSd);
	}
};

const isUserView = (context: SdContext) =>
	context.errorTid === PUBLIC_TID && context.biasTid !== PUBLIC_TID;

const addReportReading = (
	timelines: TimelineStore,
	result: RatingsEstimate,
	context: SdContext,
	keys: string[],
) => {
	if (!isUserView(context) || context.reportHistory === "") {
		return;
	}
	const reading = readReports(timelines, context, keys);
	if (reading) {
		result.agreement = reading.agreement;
		result.lastScoutedSeason = reading.lastScoutedSeason;
	}
};

const estimateBase = (
	caches: EstimateCaches,
	p: ScoutingPlayer,
	row: PlayerRatings,
	context: SdContext,
) => {
	const errors = createErrorSource(
		p,
		context.errorTid,
		getRowKey(row),
		context.seed,
	);
	const keys = getRatingKeys(row);
	const values = estimateRatingValues(caches, row, keys, context, errors);
	const { ratings, sds } = values;
	const estimatedRow = { ...row, ...ratings };
	const rawOvr = ovrFunction(estimatedRow, row.pos);
	const noise = getOvrNoise(values, estimatedRow);
	const potErrors = createPotErrors(row, context, errors, noise.variance);
	const posterior = getPosterior(
		p,
		row,
		rawOvr,
		noise,
		{ visible: context.potVisible, error: potErrors.own },
		context.season,
	);
	const result = {
		ratings,
		sds,
		ovr: posterior.ovr,
		pot: posterior.pot,
		potVisible: context.potVisible,
	};
	return { estimatedRow, keys, posterior, potErrors, result };
};

// The uncached estimate, exported so tests can check the cache against it
export const computeEstimate = (
	caches: EstimateCaches,
	p: ScoutingPlayer,
	row: PlayerRatings,
	_perspectiveTid: number,
	options: EstimateOptions,
	currentContext: SdContext,
): RatingsEstimate => {
	const context = getRowContext(row, currentContext);
	const { estimatedRow, keys, posterior, potErrors, result } = estimateBase(
		caches,
		p,
		row,
		context,
	);
	if (options.ovrs !== false) {
		addPositionOvrs(result, row, estimatedRow, potErrors, posterior, options);
	}
	if (options.intervals !== false) {
		addIntervals(result, posterior);
	}
	addReportReading(caches.timelines, result, context, keys);
	return result;
};

// Scouting levels are snapshotted per season and phase, so older estimates are rarely reused after either changes
const createContextBuilder = (world: ScoutingWorld) => {
	const getGeneration = createGenerationLabel();
	return (
		p: ScoutingPlayer,
		perspectiveTid: number,
		scoutingLevel: number,
		purpose: Purpose,
	): EstimateContext<SdContext> => {
		const knowledge = getSdContext(
			p,
			perspectiveTid,
			scoutingLevel,
			purpose,
			world,
		);
		return {
			generation: getGeneration(knowledge),
			playerKey: knowledge.playerKey,
			knowledge,
			knowledgeKey: getKnowledgeKey(knowledge),
		};
	};
};

// Team `perspectiveTid`'s belief about a player's ratings. Deterministic, so it only changes when an sd input changes, and it converges on the truth as sd shrinks. Results are cached and shared, so callers must not change them. Every estimator keeps its estimates, timelines and leans in state of its own, which clear() empties, so the app releases them when the league it describes closes.
export const createEstimator = (world: ScoutingWorld) => {
	const caches: EstimateCaches = {
		timelines: createTimelineStore(),
		leans: createLeanStore(),
	};
	const getCachedContext = createContextCache(
		world,
		createContextBuilder(world),
	);
	const memoized = memoizeEstimate(
		(p, row, perspectiveTid, options, context) =>
			computeEstimate(caches, p, row, perspectiveTid, options, context),
		(
			p: ScoutingPlayer,
			perspectiveTid: number,
			scoutingLevel: number,
			options: EstimateOptions,
		) =>
			getCachedContext(
				p,
				perspectiveTid,
				scoutingLevel,
				options.purpose ?? "display",
			),
	);
	const clearEstimates = memoized.clear;
	const clear = () => {
		clearEstimates();
		caches.timelines.clear();
		caches.leans.clear();
	};
	return Object.assign(memoized, { caches, clear });
};
