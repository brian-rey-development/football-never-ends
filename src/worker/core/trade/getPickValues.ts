import { range } from "../../../common/utils.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import updateOvrMeanStd from "../player/updateOvrMeanStd.ts";
import { getConsensusValue } from "../player/teamPerception.ts";
import type { TradePickValues } from "../../../common/types/trade.ts";
import college from "../college/index.ts";

const PLACEHOLDER_VALUE_ALREADY_PICKED = -1;

// The pro league goes on without a projection that fails
const projectedClasses = async (seasons: number[]) => {
	try {
		return await college.projectedValues(seasons);
	} catch (error) {
		console.error("College league: projecting draft classes failed", error);
		return new Map<number, number[]>();
	}
};

export const getNumPicksPerRound = () => {
	let numPicksPerRound = g.get("numActiveTeams");
	if (g.get("challengeNoDraftPicks")) {
		numPicksPerRound -= 1;
	}

	return numPicksPerRound;
};

// Use this to ignore draft prospects from any season where there are no draft picks
const getDraftPickSeasons = async () =>
	new Set(
		(await idb.cache.draftPicks.getAll())
			.map((dp) => dp.season)
			.filter((season) => typeof season === "number"),
	);

// The value of a pick is what the league expects the prospects to be worth, not what they will turn out to be
const getProspectValuesByYear = async (draftPickSeasons: Set<number>) => {
	const players = (
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => draftPickSeasons.has(p.draft.year));
	const prospects = players
		.map((p) => ({ year: p.draft.year, value: getConsensusValue(p) }))
		.sort((a, b) => b.value - a.value);

	const prospectsByYear = Map.groupBy(prospects, (prospect) => prospect.year);
	const pickValues: TradePickValues = {} as TradePickValues;
	for (const [season, rows] of prospectsByYear) {
		pickValues[season] = rows.map((row) => row.value);
	}
	return { pickValues, prospectsByYear };
};

// The picks of a class still in college are worth what the league expects of it, beside the few prospects the pro league may already hold
const addProjectedClassValues = async (
	pickValues: TradePickValues,
	draftPickSeasons: Set<number>,
	prospectsByYear: Map<number, unknown>,
) => {
	const projected = await projectedClasses(
		[...draftPickSeasons].filter(
			(season) =>
				!prospectsByYear.has(season) ||
				college.draft.classComesFromCollege(season),
		),
	);
	for (const [season, values] of projected) {
		pickValues[season] = [...(pickValues[season] ?? []), ...values].sort(
			(a, b) => b - a,
		);
	}
	return projected;
};

const countDraftedThisSeason = async () => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	return players.filter((p) => p.draft.year === g.get("season")).length;
};

// Handle case where draft is in progress. Value of PLACEHOLDER_VALUE_ALREADY_PICKED is arbitrary since these entries should never appear in a trade since the picks don't exist anymore
const addDraftInProgressPlaceholders = async (
	pickValues: TradePickValues,
	currentSeason: number,
) => {
	if (g.get("phase") !== PHASE.DRAFT) {
		return;
	}

	const numDrafted = await countDraftedThisSeason();
	if (numDrafted > 0) {
		const fakeValues = Array(numDrafted).fill(PLACEHOLDER_VALUE_ALREADY_PICKED);
		pickValues[currentSeason] = fakeValues.concat(
			pickValues[currentSeason] ?? [],
		);
	}
};

const getAvailablePickValue = (
	pickValues: TradePickValues,
	season: number,
	currentSeason: number,
	i: number,
) => {
	const value = pickValues[season]?.[i];
	const alreadyPicked =
		g.get("phase") === PHASE.DRAFT &&
		season === currentSeason &&
		value === PLACEHOLDER_VALUE_ALREADY_PICKED;
	return alreadyPicked ? undefined : value;
};

const averagePickValueAt = (
	pickValues: TradePickValues,
	seasons: number[],
	currentSeason: number,
	i: number,
) => {
	const vals = seasons
		.map((season) =>
			getAvailablePickValue(pickValues, season, currentSeason, i),
		)
		.filter((value) => value !== undefined);
	return vals.length === 0 ? undefined : Math.sumPrecise(vals) / vals.length;
};

// If no draft class has a prospect at some pick, use the value of the nearest earlier pick, or the first pick with a value if there is no earlier one
const fillDefaultGaps = (defaultValues: (number | undefined)[]) => {
	const firstValue = defaultValues.find((value) => value !== undefined);
	if (firstValue === undefined) {
		return [];
	}
	let prevValue = firstValue;
	return defaultValues.map((value) => {
		if (value !== undefined) {
			prevValue = value;
		}
		return prevValue;
	});
};

// Defaults are the average of future drafts
const addDefaultValues = (
	pickValues: TradePickValues,
	classes: Map<number, unknown>[],
	currentSeason: number,
) => {
	const seasons = [...new Set(classes.flatMap((c) => [...c.keys()]))];
	const numPicksDefault = g.get("numDraftRounds") * getNumPicksPerRound();
	const defaultValues = range(numPicksDefault).map((i) =>
		averagePickValueAt(pickValues, seasons, currentSeason, i),
	);
	pickValues.default = fillDefaultGaps(defaultValues);
};

// Estimates draft pick values from the draft prospects in the database, so team.valueChange can compute them once and cache them
const getPickValues = async (): Promise<TradePickValues> => {
	await updateOvrMeanStd();

	const draftPickSeasons = await getDraftPickSeasons();
	const { pickValues, prospectsByYear } =
		await getProspectValuesByYear(draftPickSeasons);
	const projected = await addProjectedClassValues(
		pickValues,
		draftPickSeasons,
		prospectsByYear,
	);

	const currentSeason = g.get("season");
	await addDraftInProgressPlaceholders(pickValues, currentSeason);
	addDefaultValues(pickValues, [prospectsByYear, projected], currentSeason);
	return pickValues;
};

export default getPickValues;
