import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { wrapNewValueIfCurrentlyWrapped } from "../../util/g.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { Team } from "../../../common/types/team.ts";
import gameAttributesToUI from "./gameAttributesToUI.ts";
import { unwrapGameAttribute } from "../../../common/unwrapGameAttribute.ts";
import { getAutoTicketPriceByTid } from "../game/attendance.ts";
import goatFormula from "../../util/goatFormula.ts";
import updateMeta from "./updateMeta.ts";
import { initDefaults } from "../../util/loadNames.ts";
import { disableCola, initializeCola } from "../draft/cola.ts";
import { defaultTragicDeaths } from "../../util/defaultTragicDeaths.ts";
import { defaultInjuries } from "../../util/defaultInjuries.ts";
import { initUILocalGames } from "../../util/initUILocalGames.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { storedGameAttribute } from "../../../common/storeDefs.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import college from "../college/index.ts";
import { leaveClassesToCollege } from "../draft/collegeClasses.ts";
import genPicks from "../draft/genPicks.ts";
import { restoreGeneratedClasses } from "../draft/restoreGeneratedClasses.ts";
import resetTicketPrice from "../team/resetTicketPrice.ts";

const updateMetaDifficulty = async (difficulty: number) => {
	await updateMeta({
		difficulty,
	});
};

type UpdatedGameAttributes = Partial<GameAttributesLeague>;

const isStringifiedEqual = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

const lowerLowestDifficulty = (gameAttributes: UpdatedGameAttributes) => {
	const { difficulty } = gameAttributes;
	if (
		difficulty !== undefined &&
		Object.hasOwn(g, "lowestDifficulty") &&
		difficulty < g.get("lowestDifficulty")
	) {
		gameAttributes.lowestDifficulty = difficulty;
	}
};

// Test if it's the same as default
const clearIfDefault = (
	gameAttributes: UpdatedGameAttributes,
	key: "injuries" | "tragicDeaths",
	defaultValue: unknown,
) => {
	if (
		gameAttributes[key] &&
		isStringifiedEqual(gameAttributes[key], defaultValue)
	) {
		gameAttributes[key] = undefined;
	}
};

const clearValuesEqualToDefault = (gameAttributes: UpdatedGameAttributes) => {
	lowerLowestDifficulty(gameAttributes);
	clearIfDefault(gameAttributes, "injuries", defaultInjuries);
	clearIfDefault(gameAttributes, "tragicDeaths", defaultTragicDeaths);

	// Test if it's the same as default
	if (gameAttributes.goatFormula === goatFormula.DEFAULT_FORMULA) {
		gameAttributes.goatFormula = undefined;
	}
	if (gameAttributes.goatSeasonFormula === goatFormula.DEFAULT_FORMULA_SEASON) {
		gameAttributes.goatSeasonFormula = undefined;
	}
};

const hasChanged = (
	gameAttributes: UpdatedGameAttributes,
	key: keyof GameAttributesLeague,
) => {
	const value = gameAttributes[key];
	const currentValue = unwrapGameAttribute(g, key);
	if ((value !== undefined && currentValue === value) || Number.isNaN(value)) {
		return false;
	}

	// No needless update for arrays - this matters for wrapped values like numGamesPlayoffSeries so it doesn't create an extra entry every year!
	return !(Array.isArray(value) && isStringifiedEqual(value, currentValue));
};

const getKeysToUpdate = (gameAttributes: UpdatedGameAttributes) =>
	new Set(
		helpers
			.keys(gameAttributes)
			.filter((key) => hasChanged(gameAttributes, key)),
	);

const persistGameAttribute = async <T extends keyof GameAttributesLeague>(
	key: T,
	gameAttributes: Partial<GameAttributesLeague>,
	updatedGameAttributes: UpdatedGameAttributes,
) => {
	const value = wrapNewValueIfCurrentlyWrapped(
		g,
		key,
		gameAttributes[key] as GameAttributesLeague[T],
	);
	Object.assign(updatedGameAttributes, { [key]: value });

	await idb.cache.gameAttributes.put(storedGameAttribute(key, value));

	// value will be wrapped if prior one was wrapped, even if should not be wrapped in GameAttributesLeagueWithHistory
	g.setWithoutSavingToDB(key, value as GameAttributesLeague[T]);
};

const applyCollegeLeagueChange = async () => {
	// Turning it off drops what the college league has not saved, so the league is saved first and nothing a user did is lost
	if (!g.get("collegeLeague")) {
		await idb.cache.flush();
	}
	college.onSettingChange(g.get("collegeLeague"));
	await restoreGeneratedClasses();
	await leaveClassesToCollege();
};

const getInflatedTicketPrice = async (
	t: Team,
	popRank: number,
	salaryCap: number | undefined,
) => {
	if (t.autoTicketPrice !== false) {
		return await getAutoTicketPriceByTid(t.tid);
	}

	const factor =
		helpers.defaultTicketPrice(popRank, salaryCap) /
		helpers.defaultTicketPrice(popRank);
	return helpers.localeParseFloat((t.budget.ticketPrice * factor).toFixed(2));
};

const updateTeamTicketPrice = async (
	t: Team,
	popRank: number,
	salaryCap: number | undefined,
) => {
	if (!userControlsTeam(t.tid)) {
		await resetTicketPrice(t, popRank, salaryCap);
		return true;
	}
	if (!t.adjustForInflation) {
		return false;
	}

	t.budget.ticketPrice = await getInflatedTicketPrice(t, popRank, salaryCap);
	return true;
};

const isLeagueStateLoaded = () => {
	const gValues: Record<string, unknown> = g;
	return (
		gValues.salaryCap !== undefined &&
		gValues.season !== undefined &&
		gValues.userTids !== undefined
	);
};

const getTeamsWithPopRank = async () => {
	const teams = groupByUnique(await idb.cache.teams.getAll(), (t) => t.tid);
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);
	const popRanks = helpers.getPopRanks(teamSeasons);

	return teamSeasons.flatMap((teamSeason, i) => {
		const t = teams[teamSeason.tid];
		const popRank = popRanks[i];
		return popRank === undefined || t === undefined ? [] : [{ t, popRank }];
	});
};

// Adjust budget items for inflation
const adjustBudgetForSalaryCap = async (
	updatedGameAttributes: UpdatedGameAttributes,
) => {
	if (!isLeagueStateLoaded()) {
		return;
	}

	const { salaryCap } = updatedGameAttributes;
	for (const { t, popRank } of await getTeamsWithPopRank()) {
		if (await updateTeamTicketPrice(t, popRank, salaryCap)) {
			await idb.cache.teams.put(t);
		}
	}
};

const shouldRegenerateDraftPicks = (
	toUpdate: Set<keyof GameAttributesLeague>,
) =>
	toUpdate.has("numSeasonsFutureDraftPicks") ||
	toUpdate.has("challengeNoDraftPicks") ||
	toUpdate.has("numDraftRounds") ||
	toUpdate.has("forceHistoricalRosters") ||
	(toUpdate.has("userTids") && g.get("challengeNoDraftPicks")) ||
	toUpdate.has("draftType");

type SettingsChange = {
	toUpdate: Set<keyof GameAttributesLeague>;
	updatedGameAttributes: UpdatedGameAttributes;
	skipDraftGenPicks: boolean | undefined;
};

const applyDraftTypeChange = (draftType: UpdatedGameAttributes["draftType"]) =>
	draftType === "cola" ? initializeCola() : disableCola();

const applyOtherSettingChanges = async (change: SettingsChange) => {
	const { toUpdate } = change;
	if (toUpdate.has("draftType")) {
		await applyDraftTypeChange(change.updatedGameAttributes.draftType);
	}

	if (toUpdate.has("difficulty")) {
		await updateMetaDifficulty(g.get("difficulty"));
	}

	if (toUpdate.has("userTid")) {
		await initUILocalGames();
	}

	if (!change.skipDraftGenPicks && shouldRegenerateDraftPicks(toUpdate)) {
		await genPicks();
	}
};

const persistChangedAttributes = async (
	gameAttributes: UpdatedGameAttributes,
	toUpdate: Set<keyof GameAttributesLeague>,
) => {
	// Will contain the wrapped values too
	const updatedGameAttributes: UpdatedGameAttributes = { ...gameAttributes };

	for (const key of toUpdate) {
		await persistGameAttribute(key, gameAttributes, updatedGameAttributes);
	}

	await gameAttributesToUI(updatedGameAttributes);
	return updatedGameAttributes;
};

const applyDependentChanges = async (change: SettingsChange) => {
	const { toUpdate } = change;

	// A league that is being created opens later, and the college league starts then
	if (toUpdate.has("collegeLeague") && local.leagueLoaded) {
		await applyCollegeLeagueChange();
	}

	if (toUpdate.has("salaryCap")) {
		await adjustBudgetForSalaryCap(change.updatedGameAttributes);
	}

	await applyOtherSettingChanges(change);

	// Reset playerBioInfo caches
	if (toUpdate.has("playerBioInfo")) {
		local.playerBioInfo = undefined;
		await initDefaults({ force: true });
	}
};

const setGameAttributes = async (
	gameAttributes: UpdatedGameAttributes,
	{ skipDraftGenPicks }: { skipDraftGenPicks?: boolean } = {},
) => {
	clearValuesEqualToDefault(gameAttributes);

	const toUpdate = getKeysToUpdate(gameAttributes);
	const updatedGameAttributes = await persistChangedAttributes(
		gameAttributes,
		toUpdate,
	);
	await applyDependentChanges({
		toUpdate,
		updatedGameAttributes,
		skipDraftGenPicks,
	});
};

export default setGameAttributes;
