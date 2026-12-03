import addAward from "./addAward.ts";
import addRatingsRow from "./addRatingsRow.ts";
import addRelatives from "./addRelatives.ts";
import addStatsRow from "./addStatsRow.ts";
import addToFreeAgents from "./addToFreeAgents.ts";
import augmentPartialPlayer from "./augmentPartialPlayer.ts";
import bonus from "./bonus.ts";
import checkJerseyNumberRetirement from "./checkJerseyNumberRetirement.ts";
import checkStatisticalFeat from "./checkStatisticalFeat.ts";
import develop from "./develop.ts";
import {
	abbrevsFromTeamSeasons,
	createFormatter,
	format,
	formatAll,
	getSalariesTotal,
	loadAbbrevs,
} from "./format/index.ts";
import {
	getScoutingLevel,
	getUserEstimate,
	getUserOvrPot,
	loadScoutingLevels,
	loadUserScoutingLevel,
} from "../scouting/estimate/levels.ts";
import { withInjuryReports } from "./injuryDrops.ts";
import genContract from "./genContract.ts";
import genJerseyNumber from "./genJerseyNumber.ts";
import genMoodTraits from "./genMoodTraits.ts";
import genRandomFreeAgent from "./genRandomFreeAgent.ts";
import genWeight from "./genWeight.ts";
import generate from "./generate.ts";
import getLeaders from "../player/getLeaders.ts";
import getPlayerFakeAge from "./getPlayerFakeAge.ts";
import heightToRating from "./heightToRating.ts";
import injury from "./injury.ts";
import killOne from "./killOne.ts";
import limitRating from "./limitRating.ts";
import madeHof from "./madeHof.ts";
import moodInfo from "./moodInfo.ts";
import moodInfos from "./moodInfos.ts";
import name, { nameFromBioInfo } from "./name.ts";
import { ovr, compositeRating } from "@fne/football";
import { estimateRatings } from "../scouting/estimate/liveEstimator.ts";
import pos from "./pos.ts";
import release from "./release.ts";
import remove from "./remove.ts";
import retire from "./retire.ts";
import setContractDemand from "./setContractDemand.ts";
import setJerseyNumber from "./setJerseyNumber.ts";
import sign from "./sign.ts";
import shouldRetire from "./shouldRetire.ts";
import skills from "./skills.ts";
import stats from "./stats.ts";
import updateOvrMeanStd from "./updateOvrMeanStd.ts";
import updateValues from "./updateValues.ts";
import { getUserValue, loadUserValueInputs } from "./userValue.ts";
import value from "./value.ts";
import valueCombineOvrPot from "./valueCombineOvrPot.ts";

export default {
	addAward,
	addRatingsRow,
	abbrevsFromTeamSeasons,
	addRelatives,
	addStatsRow,
	addToFreeAgents,
	augmentPartialPlayer,
	bonus,
	checkJerseyNumberRetirement,
	checkStatisticalFeat,
	compositeRating,
	createFormatter,
	develop,
	format,
	formatAll,
	estimateRatings,
	getScoutingLevel,
	getUserEstimate,
	getUserOvrPot,
	getUserValue,
	withInjuryReports,
	loadScoutingLevels,
	loadUserScoutingLevel,
	loadUserValueInputs,
	genContract,
	genJerseyNumber,
	genRandomFreeAgent,
	genMoodTraits,
	genWeight,
	generate,
	getLeaders,
	getPlayerFakeAge,
	heightToRating,
	injury,
	killOne,
	limitRating,
	getSalariesTotal,
	loadAbbrevs,
	madeHof,
	moodInfo,
	moodInfos,
	name,
	nameFromBioInfo,
	ovr,
	pos,
	release,
	remove,
	retire,
	sign,
	setContractDemand,
	setJerseyNumber,
	shouldRetire,
	skills,
	stats,
	updateOvrMeanStd,
	updateValues,
	value,
	valueCombineOvrPot,
};
