import { PHASE } from "../../common/constants.ts";
import { ensureExecutivesSafely } from "../core/executive/gm/index.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { toUI } from "../util/toUI.ts";
import type { Conditions } from "../../common/types/env.ts";
import type {
	GameAttributesLeague,
	Conf,
} from "../../common/types/gameAttributes.ts";
import { type NonEmptyArray } from "@fne/kernel";
import { PointsFormulaEvaluator } from "../core/team/evaluatePointsFormula.ts";
import type { Settings } from "../../common/settingsTypes.ts";
import { initDefaults } from "../util/loadNames.ts";
import { omit } from "../../common/utils.ts";
import { TOO_MANY_TEAMS_TOO_SLOW } from "../core/season/newScheduleGood.ts";
import { getNumPlayoffTeamsRaw } from "../core/season/getNumPlayoffTeams.ts";
import { defaultTragicDeaths } from "../util/defaultTragicDeaths.ts";
import { defaultInjuries } from "../util/defaultInjuries.ts";
import { defaultJerseyNumbers } from "../core/player/defaultJerseyNumbers.ts";
import { getPlayoffsByConfFromSettings } from "../core/season/getPlayoffsByConf.ts";
import { putMetaAttribute } from "../db/metaAttributes.ts";
import { getDefaultSettingsOverrides } from "../views/newLeague.ts";
import setGameAttributes from "../core/league/setGameAttributes.ts";
import setRepeatSeason from "../core/league/setRepeatSeason.ts";
import { getNumPlayoffByes } from "../core/season/getNumPlayoffByes.ts";
import newSchedule from "../core/season/newSchedule.ts";
import seasonValidatePlayoffSettings from "../core/season/validatePlayoffSettings.ts";

const getDefaultInjuries = () => {
	return defaultInjuries;
};

const getDefaultJerseyNumbers = () => {
	return defaultJerseyNumbers;
};

const getDefaultNewLeagueSettings = async () => {
	return (await getDefaultSettingsOverrides()) ?? {};
};

const getDefaultTragicDeaths = () => {
	return defaultTragicDeaths;
};

const getNumPlayoffTeams = ({
	confs,
	numRounds,
	numPlayoffByes,
	playIn,
	playoffsByConf,
}: {
	confs: NonEmptyArray<Conf>;
	numRounds: number;
	numPlayoffByes: number;
	playIn: boolean;
	playoffsByConf: boolean;
}) => {
	const byConf = getPlayoffsByConfFromSettings({
		playoffsByConf,
		confs,
	});

	const actualNumPlayoffByes = getNumPlayoffByes({
		numPlayoffByes,
		byConf,
	});

	const numTeams = getNumPlayoffTeamsRaw({
		byConf,
		numRounds,
		numPlayoffByes: actualNumPlayoffByes,
		playIn,
	});
	const numPlayoffTeams = numTeams.numPlayoffTeams + numTeams.numPlayInTeams;
	return numPlayoffTeams;
};

const getPlayerBioInfoDefaults = initDefaults;

const updateDefaultSettingsOverrides = async (
	defaultSettingsOverrides: Partial<Settings>,
) => {
	if (Object.keys(defaultSettingsOverrides).length === 0) {
		await idb.meta.delete("attributes", "defaultSettingsOverrides");
	} else {
		await putMetaAttribute(
			"defaultSettingsOverrides",
			defaultSettingsOverrides,
		);
	}
};

const updateGameAttributes = async (
	gameAttributes: Partial<GameAttributesLeague>,
) => {
	await setGameAttributes(gameAttributes);
	await ensureExecutivesSafely();
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const updateGameAttributesGodMode = async (
	settings: Settings,
	conditions: Conditions,
) => {
	const gameAttributes: Partial<GameAttributesLeague> = omit(settings, [
		"repeatSeason",
	]);

	const currentRepeatSeasonType = g.get("repeatSeason")?.type ?? "disabled";
	const repeatSeason = settings.repeatSeason;

	if (repeatSeason !== "disabled" && repeatSeason !== currentRepeatSeasonType) {
		if (g.get("phase") < 0 || g.get("phase") > PHASE.DRAFT_LOTTERY) {
			throw new Error("Groundhog Day can only be enabled before the draft");
		}
	}

	if (
		gameAttributes.forceHistoricalRosters &&
		!g.get("forceHistoricalRosters")
	) {
		if (g.get("phase") < 0 || g.get("phase") > PHASE.DRAFT_LOTTERY) {
			throw new Error(
				"Force Historical Rosters can only be enabled before the draft",
			);
		}
	}

	// Will be handled in setRepeatSeason, don't pass through a string
	delete gameAttributes.repeatSeason;

	// Check schedule, unless it'd be too slow
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	if (teams.length < TOO_MANY_TEAMS_TOO_SLOW) {
		newSchedule(
			teams.map((t) => ({
				tid: t.tid,
				seasonAttrs: {
					cid: t.cid,
					did: t.did,
				},
			})),
			conditions,
		);
	}

	await setGameAttributes(gameAttributes);
	await ensureExecutivesSafely();

	if (repeatSeason !== currentRepeatSeasonType) {
		await setRepeatSeason(repeatSeason);
	}

	await idb.cache.flush();

	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const validatePointsFormula = (pointsFormula: string) => {
	if (pointsFormula !== "") {
		new PointsFormulaEvaluator(pointsFormula);
	}
};

const validatePlayoffSettings = ({
	numRounds,
	numPlayoffByes,
	numActiveTeams,
	playIn,
	playoffsByConf,
	confs,
}: {
	numRounds: number;
	numPlayoffByes: number;
	numActiveTeams: number | undefined;
	playIn: boolean;
	playoffsByConf: boolean;
	confs: GameAttributesLeague["confs"];
}) => {
	const byConf = getPlayoffsByConfFromSettings({
		playoffsByConf,
		confs,
	});

	seasonValidatePlayoffSettings({
		numRounds,
		numPlayoffByes: getNumPlayoffByes({ numPlayoffByes, byConf }),
		numActiveTeams,
		playIn,
		byConf,
	});
};

export const settingsApi = {
	updateGameAttributes,
	updateGameAttributesGodMode,
	validatePointsFormula,
	validatePlayoffSettings,
	getNumPlayoffTeams,
	getDefaultInjuries,
	getDefaultJerseyNumbers,
	getDefaultTragicDeaths,
	getPlayerBioInfoDefaults,
	getDefaultNewLeagueSettings,
	updateDefaultSettingsOverrides,
};

type SettingsApi = typeof settingsApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends SettingsApi {}
}
