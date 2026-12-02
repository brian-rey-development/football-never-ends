import type { PlayerRatings } from "../types.ts";
import { getPlayerFacts } from "./facts.ts";
import { getReportPrecisionFor, getTeamReports } from "./teamReports.ts";
import {
	encodeReports,
	encodeSeasons,
	hasSeason,
	parseReports,
} from "./encoding.ts";
import {
	PUBLIC_TID,
	type Purpose,
	type ScoutingPlayer,
	type SdContext,
} from "./types.ts";
import type { ScoutingWorld } from "./world.ts";

const isUserPerspective = (perspectiveTid: number, world: ScoutingWorld) =>
	world.userTids.includes(perspectiveTid);

type OwnSeasons = { seasons: string; current: boolean };

const NOT_OWN: OwnSeasons = { seasons: "", current: false };

// The one rule for a player being the team's own in a season, for the current row and past ones alike: he has a stats row with the team that season, or he is on the team now and the season is this one. A player traded or released this season keeps his current row's own-team knowledge through his stats. One pass finds both the seasons and whether this one is among them, and the market has none of either.
const getOwnSeasons = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	season: number,
): OwnSeasons => {
	if (perspectiveTid === PUBLIC_TID) {
		return NOT_OWN;
	}
	let seasons: number[] | undefined;
	let current = p.tid === perspectiveTid;
	for (const row of p.stats) {
		if (row.tid === perspectiveTid) {
			(seasons ??= []).push(row.season);
			current ||= row.season === season;
		}
	}
	if (current) {
		(seasons ??= []).push(season);
	}
	return seasons === undefined
		? NOT_OWN
		: { seasons: encodeSeasons(seasons), current };
};

// AI teams never have hidden potential. Their scouts are modeled by how precisely they see ratings, but a team that can't see potential can't draft or trade for it, and the league's draft and trade market is built on teams that do. Only the user's team is asked to scout it. The grant is for decisions the AI makes (a perception, the AI draft, a trade or a free agent signing) and a caller says so with purpose "ai". What is shown to the user never gets it, not even for the user's own team during auto play or in spectator mode.
const getAiPotential = (
	perspectiveTid: number,
	purpose: Purpose,
	userPerspective: boolean,
	world: ScoutingWorld,
) =>
	purpose === "ai" &&
	(!userPerspective || !world.userControlsTeam(perspectiveTid));

const canSeePotential = (
	ownTeam: boolean,
	reportPrecision: number,
	aiPotential: boolean,
) => ownTeam || reportPrecision > 0 || aiPotential;

// What the team has of its own about a player: his seasons with it, the reports it has of him and whether it can see his potential
const getTeamKnowledge = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	purpose: Purpose,
	world: ScoutingWorld,
) => {
	const userPerspective = isUserPerspective(perspectiveTid, world);
	const own = getOwnSeasons(p, perspectiveTid, world.season);
	const reports = getTeamReports(p, perspectiveTid, userPerspective, world);
	const reportPrecision = getReportPrecisionFor(reports);
	const aiPotential = getAiPotential(
		perspectiveTid,
		purpose,
		userPerspective,
		world,
	);
	return {
		userPerspective,
		own,
		reports,
		reportPrecision,
		aiPotential,
		potVisible: canSeePotential(own.current, reportPrecision, aiPotential),
	};
};

// The single place every precision input is read from. The scouting level of the perspective team must already be loaded by the caller. It runs on every estimate lookup, cached or not, so it builds the context as one object and takes what does not depend on the team from the player's facts.
export const getSdContext = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	purpose: Purpose,
	world: ScoutingWorld,
): SdContext => {
	const facts = getPlayerFacts(p, world);
	const team = getTeamKnowledge(p, perspectiveTid, purpose, world);
	const { season } = world;
	return {
		scoutingLevel,
		lid: world.lid,
		playerKey: facts.playerKey,
		season,
		rowSeason: season,
		ownTeam: team.own.current,
		reportPrecision: team.reportPrecision,
		errorTid: team.userPerspective ? PUBLIC_TID : perspectiveTid,
		biasTid: perspectiveTid,
		aiPotential: team.aiPotential,
		potVisible: team.potVisible,
		ownSeasons: team.own.seasons,
		reportHistory: encodeReports(team.reports),
		injuryHistory: facts.injuryHistory,
		playShares: facts.playShares,
		bornYear: facts.bornYear,
		draftYear: facts.draftYear,
		seed: world.scoutingSeed,
	};
};

// What the team knew when a past season's row was current. A report only helps readings made after it arrived.
const getPastContext = (row: PlayerRatings, context: SdContext): SdContext => {
	const ownTeam = hasSeason(context.ownSeasons, row.season);
	const reportPrecision = getReportPrecisionFor(
		parseReports(context.reportHistory).filter(
			(report) => report.deliveredSeason <= row.season,
		),
	);
	return {
		...context,
		rowSeason: row.season,
		ownTeam,
		reportPrecision,
		potVisible: canSeePotential(ownTeam, reportPrecision, context.aiPotential),
	};
};

// Past rows are read with what the team knew when they were current
export const getRowContext = (row: PlayerRatings, currentContext: SdContext) =>
	row.season < currentContext.season
		? getPastContext(row, currentContext)
		: currentContext;
