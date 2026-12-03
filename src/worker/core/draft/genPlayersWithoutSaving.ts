import { ratingsAtDraft } from "../player/ratingsAtDraft.ts";
import { PLAYER } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { minBy, assertDefined } from "../../../common/utils.ts";
import { randInt, shuffle } from "../../../common/random.ts";
import college from "../college/index.ts";
import bonus from "../player/bonus.ts";
import develop from "../player/develop.ts";
import generate from "../player/generate.ts";
import playerName from "../player/name.ts";

// To improve the distribution of DP ages in leagues with modified draftAges, this code will change the % of players who declare for draft each year to work better with modified draftAges settings. Previously, it was just a constant defaultFractionPerYear.
const defaultFractionPerYear = 0.5;

// For default values of numYearsBeforeLastYear, output is 0.5
const getFractionPerYear = (ageGap: number) => {
	if (ageGap === 0) {
		return 1;
	}

	// For small number of years, just do default
	if (ageGap <= 3) {
		return defaultFractionPerYear;
	}

	// Find fractionPerYear such that the amount remaining in the last year is below 1/ageGap. This will result in a larger number of players in the last year than the year before (or possibly many years before), but that's okay I guess.
	for (let fractionPerYear = 0; fractionPerYear < 1; fractionPerYear += 0.01) {
		let result = 1;
		let enteringDraftThisYear = 0;
		for (let i = 0; i < ageGap; i++) {
			enteringDraftThisYear = result * fractionPerYear;
			result -= enteringDraftThisYear;
		}
		if (result < 1 / ageGap) {
			return fractionPerYear;
		}
	}

	// Should never happen
	return 1 / ageGap;
};

const developOneSeason = (p: PlayerWithoutKey) => {
	develop(p, 1, true);
};

// Based on draftAges, forceRetireAge, and forceRetireSeasons settings, check how many players we need per draft class to fill the league. KEEP IN SYNC WITH LEAGUE CREATION seasonsSimmed
const getBaseNumPlayers = (initialBaseNumPlayers: number) => {
	let baseNumPlayers = initialBaseNumPlayers;
	const draftAges = g.get("draftAges");
	const forceRetireAge = g.get("forceRetireAge");
	const forceRetireSeasons = g.get("forceRetireSeasons");
	const averageDraftAge = Math.round((draftAges[0] + draftAges[1]) / 2); // Ideally this would be more intelligently determined, based on getFractionPerYear
	const forceRetireAgeDiff = forceRetireAge - averageDraftAge;
	let forceRetireDiff = 0;
	if (forceRetireAgeDiff > 0 && forceRetireSeasons > 0) {
		forceRetireDiff = Math.min(forceRetireAgeDiff, forceRetireSeasons);
	} else {
		forceRetireDiff = Math.max(forceRetireAgeDiff, forceRetireSeasons);
	}
	if (forceRetireAgeDiff > 0 || forceRetireSeasons > 0) {
		const numActivePlayers =
			(g.get("maxRosterSize") + 1) * g.get("numActiveTeams");
		const numSeasonsPerPlayer = forceRetireDiff;
		const numPlayersNeededPerYear = Math.ceil(
			numActivePlayers / numSeasonsPerPlayer,
		);
		if (numPlayersNeededPerYear > baseNumPlayers) {
			baseNumPlayers = numPlayersNeededPerYear;
		}
	}
	return baseNumPlayers;
};

const generateProspects = async (
	numPlayers: number,
	baseAge: number,
	draftYear: number,
) => {
	const prospects: PlayerWithoutKey[] = [];
	for (let i = 0; i < numPlayers; i++) {
		const name = await playerName();
		const p = generate(PLAYER.UNDRAFTED, baseAge, draftYear, false, name);

		// Just for ovr/pot
		develop(p, 0);

		prospects.push(p);
	}
	return prospects;
};

// Add a fudge factor, used when sorting to add a little randomness to players entering draft. This may
// seem quite large, but empirically it seems to work well.
const getFudgeFactor = (
	fudgeFactors: WeakMap<PlayerWithoutKey, number>,
	p: PlayerWithoutKey,
) => fudgeFactors.getOrInsertComputed(p, () => randInt(-50, 50));

// Do one season at a time, keeping the lowest pot players in college for another season
const pickProspectsEnteringDraft = (
	prospects: PlayerWithoutKey[],
	minMaxAgeDiff: number,
) => {
	let remaining = prospects;
	let enteringDraft: PlayerWithoutKey[] = [];

	const fractionPerYear = getFractionPerYear(minMaxAgeDiff);

	// Player generation assumes prospects are generated at 19 and develop for two seasons before declaring, which predates `draftAges`, and the ratings distribution is tuned around those two seasons
	for (let i = 0; i < 2; i++) {
		for (const p of remaining) {
			developOneSeason(p);
		}
	}

	const fudgeFactors = new WeakMap<PlayerWithoutKey, number>();

	for (let i = 0; i < minMaxAgeDiff + 1; i++) {
		// The % of players declaring each year is determined by fractionPerYear, except in last year when all players declare.
		const cutoff =
			i === minMaxAgeDiff
				? remaining.length
				: Math.round(fractionPerYear * remaining.length);

		remaining.sort(
			(a, b) =>
				b.ratings[0].pot +
				getFudgeFactor(fudgeFactors, b) -
				(a.ratings[0].pot + getFudgeFactor(fudgeFactors, a)),
		);
		enteringDraft = enteringDraft.concat(remaining.slice(0, cutoff));
		remaining = remaining.slice(cutoff); // Each player staying in college, develop 1 year more

		for (const p of remaining) {
			developOneSeason(p);
		}
	}

	return enteringDraft;
};

// Small chance of making top 4 players (in 70 player draft) special - on average, one per draft class
const maybeMakeSpecialPlayers = (
	enteringDraft: PlayerWithoutKey[],
	numPlayers: number,
) => {
	const numSpecialPlayerChances = Math.round((4 / 70) * numPlayers);

	for (let i = 0; i < numSpecialPlayerChances; i++) {
		if (Math.random() < 1 / numSpecialPlayerChances) {
			const p = enteringDraft[i];
			assertDefined(p);
			bonus(p);
			develop(p, 0); // Recalculate ovr/pot
		}
	}
};

const getNumPlayersToNerf = (
	enteringDraft: PlayerWithoutKey[],
	numExistingPlayers: number,
	normalNumPlayers: number,
	forceScrubs: boolean,
) => {
	if (forceScrubs) {
		return enteringDraft.length;
	}

	// Any new players created beyond normalNumPlayers, make sure to nerf them
	const playersRemainingToHitNormalNumPlayers =
		normalNumPlayers - numExistingPlayers;
	if (playersRemainingToHitNormalNumPlayers <= 0) {
		return enteringDraft.length;
	}
	return enteringDraft.length - playersRemainingToHitNormalNumPlayers;
};

// If user has increased the number of rounds, ensure excess players are scrubs
const nerfExcessPlayers = (
	enteringDraft: PlayerWithoutKey[],
	existingPlayers: PlayerWithoutKey[],
	normalNumPlayers: number,
	forceScrubs: boolean,
) => {
	const worstPlayer = minBy(
		[...existingPlayers, ...enteringDraft],
		(p) => ratingsAtDraft(p).ovr,
	);
	assertDefined(worstPlayer);

	const numPlayersToNerf = getNumPlayersToNerf(
		enteringDraft,
		existingPlayers.length,
		normalNumPlayers,
		forceScrubs,
	);

	shuffle(enteringDraft);
	for (let i = 0; i < numPlayersToNerf; i++) {
		const p = enteringDraft[i];
		assertDefined(p);
		const ovrDiff = p.ratings[0].ovr - ratingsAtDraft(worstPlayer).ovr;
		if (ovrDiff > 0) {
			bonus(p, -ovrDiff / 2);
			develop(p, 0);
		}
	}
};

// No college for players 18 or younger
const clearCollegeForYoungProspects = (enteringDraft: PlayerWithoutKey[]) => {
	for (const p of enteringDraft) {
		const ageAtDraft = p.draft.year - p.born.year;
		if (ageAtDraft <= 18) {
			p.college = "";
		}
	}
};

const genPlayersWithoutSaving = async (
	draftYear: number,
	existingPlayers: PlayerWithoutKey[],
	forceScrubs?: boolean,
): Promise<PlayerWithoutKey[]> => {
	// If user has increased the number of rounds - code below ensures excess players are scrubs.
	// If user has decreased the number of rounds - keep number of prospects the same, more will go undrafted.
	const normalNumPlayers = college.draft.normalPoolSize();
	const baseNumPlayers = getBaseNumPlayers(college.draft.basePoolSize());

	const numPlayers = baseNumPlayers - existingPlayers.length;

	if (numPlayers <= 0) {
		return [];
	}

	if (!forceScrubs) {
		// If it's mostly real players, generate scrubs
		const numRealPlayers = existingPlayers.filter((p) => p.real).length;
		forceScrubs = numRealPlayers > 0.5 * normalNumPlayers;
	}

	const draftAges = g.get("draftAges");
	let baseAge = draftAges[0] - (draftYear - g.get("season"));
	// Two seasons of development follow, see below
	baseAge -= 2;
	const minMaxAgeDiff = draftAges[1] - draftAges[0];

	const prospects = await generateProspects(numPlayers, baseAge, draftYear);

	const enteringDraft = pickProspectsEnteringDraft(prospects, minMaxAgeDiff);

	if (existingPlayers.length === 0) {
		maybeMakeSpecialPlayers(enteringDraft, numPlayers);
	}

	if (normalNumPlayers < baseNumPlayers || forceScrubs) {
		nerfExcessPlayers(
			enteringDraft,
			existingPlayers,
			normalNumPlayers,
			forceScrubs,
		);
	}

	clearCollegeForYoungProspects(enteringDraft);

	return enteringDraft;
};

export default genPlayersWithoutSaving;
