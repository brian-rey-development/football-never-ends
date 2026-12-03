import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import type { RealTeamInfo } from "../../../common/schemas.ts";
import type { Team, TeamSeason } from "../../../common/types/team.ts";
import { PHASE } from "../../../common/constants.ts";
import { applyRealTeamInfo } from "../../../common/applyRealTeamInfo.ts";
import { logTeamLogo, logTeamRename } from "./teamInfoLog.ts";
import { getTeamInfoCache } from "../team/getTeamInfoCache.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import updateMeta from "../league/updateMeta.ts";

// After the playoffs, the TeamSeason row of the current season is for a season that is already completed, so scheduled events should not change it. The TeamSeason row for the next season is created from the Team in the preseason, before scheduled events are processed.
export const isSeasonCompleted = (phase: number) => {
	return phase > PHASE.PLAYOFFS;
};

type TeamInfoEventInfo = Extract<ScheduledEvent, { type: "teamInfo" }>["info"];

type OldTeamInfo = {
	region: string;
	name: string;
	imgURL: string | undefined;
	imgURLSmall: string | undefined;
};

// A confsDivs event in the same season/phase has the division of this team after everything else in that season/phase, so it overrides the division here no matter which event is processed first. This is the same as what happens in normalizeScheduledEvents.
const withoutOverriddenDid = (
	eventInfo: TeamInfoEventInfo,
	confsDivsDids: Map<number, number>,
) => {
	if (eventInfo.did !== undefined && confsDivsDids.has(eventInfo.tid)) {
		const { did: _ignored, ...rest } = eventInfo;
		return rest;
	}
	return eventInfo;
};

const settleDivision = (t: Team) => {
	// Make sure this didn't fuck up the cid somehow, such as if the user moved a team to a new conference, but then the scheduled event only has the div because it assumes conference didn't change. THIS WOULD BE LESS LIKELY TO HAPPEN IF NEW DIVS/CONFS WERE NOT CREATED BEFORE TEAM DID/CID VALUES WERE UPDATED! https://mail.google.com/mail/u/0/#inbox/FMfcgxwKkRDqKPHCkJdLXcZvNCxhbGzn
	const divs = g.get("divs");
	const div = divs.find((div) => div.did === t.did) ?? divs[0];
	if (!div) {
		throw new Error("No divisions");
	}
	t.did = div.did;
	t.cid = div.cid;
	return div;
};

const applyTeamInfo = (t: Team, info: TeamInfoEventInfo) => {
	const old: OldTeamInfo = {
		region: t.region,
		name: t.name,
		imgURL: t.imgURL,
		imgURLSmall: t.imgURLSmall,
	};
	Object.assign(t, info);

	// If imgURL is defined in scheduled event but imgURLSmall is not, delete old imgURLSmall. Otherwise LAC wind up having a the Wings logo in imgURLSmall!
	const deleteImgURLSmall = info.imgURL && !info.imgURLSmall && t.imgURLSmall;
	if (deleteImgURLSmall) {
		delete t.imgURLSmall;
	}

	return { old, deleteImgURLSmall, div: settleDivision(t) };
};

type AppliedTeamInfo = ReturnType<typeof applyTeamInfo>;

const updateTeamSeason = async (
	teamSeason: TeamSeason,
	info: TeamInfoEventInfo,
	applied: AppliedTeamInfo,
) => {
	Object.assign(teamSeason, info);
	if (applied.deleteImgURLSmall) {
		delete teamSeason.imgURLSmall;
	}
	teamSeason.did = applied.div.did;
	teamSeason.cid = applied.div.cid;
	await idb.cache.teamSeasons.put(teamSeason);
};

const getTeamSeason = (tid: number, season: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [tid, season]);

// Disabled teams have no team season
const updateTeamSeasonForInfo = async (
	t: Team,
	info: TeamInfoEventInfo,
	ctx: Pick<TeamInfoContext, "season" | "phase">,
	applied: AppliedTeamInfo,
) => {
	const completed = isSeasonCompleted(ctx.phase);
	const teamSeason = completed
		? undefined
		: await getTeamSeason(info.tid, ctx.season);
	if (teamSeason) {
		await updateTeamSeason(teamSeason, info, applied);
	} else if (!t.disabled && !completed) {
		throw new Error(
			`No team season found in scheduled event: ${info.tid}, ${ctx.season}`,
		);
	}
};

const logRename = (
	t: Team,
	old: OldTeamInfo,
	season: number,
	kind: { type: "teamRelocation" | "teamRename"; label: string },
) => {
	const text = logTeamRename(t, old, season, kind.type);
	return `<b>${kind.label}:</b> ${text}`;
};

const logTeamInfoChange = (
	t: Team,
	info: TeamInfoEventInfo,
	old: OldTeamInfo,
	season: number,
) => {
	if (info.region && info.region !== old.region) {
		const kind = { type: "teamRelocation", label: "Team relocation" } as const;
		return { eventLogTexts: [logRename(t, old, season, kind)], renamed: true };
	}
	if (info.name !== undefined && info.name !== old.name) {
		const kind = { type: "teamRename", label: "Team rename" } as const;
		return { eventLogTexts: [logRename(t, old, season, kind)], renamed: true };
	}
	if (info.imgURL && info.imgURL !== old.imgURL) {
		logTeamLogo(t, season);
	}
	return { eventLogTexts: [], renamed: false };
};

export type TeamInfoContext = {
	season: number;
	phase: number;
	realTeamInfo: RealTeamInfo | undefined;
	confsDivsDids: Map<number, number>;
};

const findEventTeam = (teams: Team[], tid: number) => {
	const t = teams.find((t2) => t2.tid === tid);
	if (!t) {
		throw new Error(`No team found in scheduled event: ${tid}`);
	}
	return t;
};

const updateTeamAndSeason = async (
	t: Team,
	info: TeamInfoEventInfo,
	ctx: TeamInfoContext,
) => {
	if (ctx.realTeamInfo) {
		applyRealTeamInfo(info, ctx.realTeamInfo, ctx.season);
	}

	const applied = applyTeamInfo(t, info);
	await idb.cache.teams.put(t);
	await updateTeamSeasonForInfo(t, info, ctx, applied);
	return applied.old;
};

export const processTeamInfo = async (
	eventInfo: TeamInfoEventInfo,
	ctx: TeamInfoContext,
) => {
	// Update Team, and also TeamSeason unless isSeasonCompleted
	const info = withoutOverriddenDid(eventInfo, ctx.confsDivsDids);

	const teams = await idb.cache.teams.getAll();
	const t = findEventTeam(teams, info.tid);
	const old = await updateTeamAndSeason(t, info, ctx);
	const log = logTeamInfoChange(t, info, old, ctx.season);

	await setGameAttributes({ teamInfoCache: getTeamInfoCache(teams) });

	if (info.tid === g.get("userTid") && log.renamed) {
		await updateMeta();
	}

	return log.eventLogTexts;
};
