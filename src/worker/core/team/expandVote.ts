import { PHASE } from "../../../common/constants.ts";
import getTeamInfos from "../../../common/getTeamInfos.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Team } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import { toUI } from "../../util/toUI.ts";
import logEvent from "../../util/logEvent.ts";
import { getVoteResult } from "./relocateVote.ts";
import geographicCoordinates from "../../../common/geographicCoordinates.ts";
import { DEFAULT_COORDS, calcDistance } from "./cluster.ts";
import { minBy, assertDefined } from "../../../common/utils.ts";
import { choice } from "../../../common/random.ts";
import expansionDraftAdvanceToPlayerProtection from "../expansionDraft/advanceToPlayerProtection.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import newPhase from "../phase/newPhase.ts";

type TeamForDid = {
	did: number;
	disabled: boolean;
	region: string;
};

// If divs are uneven size, only look at the smallest one(s) as candidate divs for the expansion team.
// newDids is to handle multiple teams coming in at the same time - don't put them in the same div!
const getCandidateDids = (teams: TeamForDid[], newDids: number[]) => {
	const divCounts: Record<string, number> = {};
	for (const did of [...teams.map((t) => t.did), ...newDids]) {
		divCounts[did] ??= 0;
		divCounts[did] += 1;
	}
	const minDivSize = Math.min(...Object.values(divCounts));
	return Object.keys(divCounts)
		.filter((did) => divCounts[did] === minDivSize)
		.map((did) => Number.parseInt(did));
};

type Coords = [number, number];

const averageRegionCoords = (divTeams: TeamForDid[]): Coords | undefined => {
	let latitude = 0;
	let longitude = 0;
	for (const t of divTeams) {
		const coords = geographicCoordinates[t.region];
		if (!coords) {
			return;
		}
		latitude += coords.latitude;
		longitude += coords.longitude;
	}
	return [latitude / divTeams.length, longitude / divTeams.length];
};

// First try by team regions, since that will be more accurate
const findCentersByTeamRegions = (
	teams: TeamForDid[],
	divCenters: Map<number, Coords>,
	didsMissingCenters: Set<number>,
) => {
	for (const did of didsMissingCenters) {
		const divTeams = teams.filter((t) => t.did === did && !t.disabled);
		const center =
			divTeams.length > 0 ? averageRegionCoords(divTeams) : undefined;
		if (center) {
			divCenters.set(did, center);
			didsMissingCenters.delete(did);
		}
	}
};

// If that didn't find centers for all divs, then try based on division names
const findCentersByDivNames = (
	divCenters: Map<number, Coords>,
	didsMissingCenters: Set<number>,
) => {
	const divs = g.get("divs");
	for (const did of didsMissingCenters) {
		const div = divs.find((div) => div.did === did);
		if (div) {
			const divCoords = DEFAULT_COORDS[div.name];
			if (divCoords) {
				divCenters.set(did, divCoords);
				didsMissingCenters.delete(did);
			}
		}
	}
};

// If we know the location of the current divisions (either based on their team regions, or based on averaging together all the teams), then use that information to pick the best did
const findDivCenters = (teams: TeamForDid[], candidateDids: number[]) => {
	const divCenters = new Map<number, Coords>();
	const didsMissingCenters = new Set(candidateDids);

	findCentersByTeamRegions(teams, divCenters, didsMissingCenters);
	if (didsMissingCenters.size > 0) {
		findCentersByDivNames(divCenters, didsMissingCenters);
	}
	return { divCenters, allKnown: didsMissingCenters.size === 0 };
};

// We know the coords of all the divisions, so use that to pick the closest one
const getClosestDid = (
	candidateDids: number[],
	divCenters: Map<number, Coords>,
	region: string,
) => {
	const { latitude, longitude } = geographicCoordinates[region]!;
	const newCenter: Coords = [latitude, longitude];
	return minBy(candidateDids, (did) =>
		calcDistance(divCenters.get(did)!, newCenter),
	)!;
};

const getBestDid = (
	teams: TeamForDid[],
	region: string,
	newDids: number[],
): number => {
	const candidateDids = getCandidateDids(teams, newDids);
	if (candidateDids.length === 0) {
		throw new Error("Should never happen");
	}
	if (candidateDids.length === 1) {
		return candidateDids[0]!;
	}

	// Without the coords of all the divisions, just pick one randomly
	const { divCenters, allKnown } = findDivCenters(teams, candidateDids);
	if (!allKnown) {
		return choice(candidateDids);
	}
	return getClosestDid(candidateDids, divCenters, region);
};

type TeamInfo = ReturnType<typeof getTeamInfos>[number];

const getExpansionTeamInfos = (abbrevs: string[]) =>
	getTeamInfos(
		abbrevs.map((abbrev, i) => ({
			tid: g.get("numTeams") + 1 + i,
			cid: -1,
			did: -1,
			abbrev,
		})),
	);

// If a disabled team has this abbrev, reuse their tid
const makeTidAllocator = (teams: Team[]) => {
	let maxPrevTid = g.get("numTeams") - 1;
	return (abbrev: string) => {
		const disabledTid = teams.findIndex(
			(t) => t.abbrev === abbrev && t.disabled,
		);
		if (disabledTid >= 0) {
			return disabledTid;
		}
		maxPrevTid += 1;
		return maxPrevTid;
	};
};

const toExpansionTeam = (t: TeamInfo, tid: number, did: number) => ({
	abbrev: t.abbrev,
	region: t.region,
	name: t.name,
	imgURL: t.imgURL,
	imgURLSmall: t.imgURLSmall,
	colors: t.colors,
	jersey: t.jersey,
	pop: String(t.pop),
	stadiumCapacity: String(g.get("defaultStadiumCapacity")),
	did: String(did),
	takeControl: false,
	tid,
});

const buildExpansionTeams = async (abbrevs: string[]) => {
	const teams = await idb.cache.teams.getAll();
	const allocateTid = makeTidAllocator(teams);
	const newDids: number[] = [];
	return getExpansionTeamInfos(abbrevs).map((t) => {
		const tid = allocateTid(t.abbrev);
		const did = getBestDid(teams, t.region, newDids);
		newDids.push(did);
		return toExpansionTeam(t, tid, did);
	});
};

const clearAutoExpand = () =>
	setGameAttributes({
		autoExpand: undefined,
	});

const advanceToPlayerProtection = async (conditions: Conditions) => {
	const errors = await expansionDraftAdvanceToPlayerProtection(
		false,
		conditions,
	);
	if (errors) {
		throw new Error(errors.join("; "));
	}
};

const startExpansionDraft = async (
	abbrevs: string[],
	conditions: Conditions,
) => {
	const expansionTeams = await buildExpansionTeams(abbrevs);

	await setGameAttributes({
		expansionDraft: {
			phase: "setup",
			teams: expansionTeams,
		},
	});

	await advanceToPlayerProtection(conditions);

	// Need to clear autoExpand before newPhase or autoPlay might call expandVote again
	await clearAutoExpand();
	await newPhase(PHASE.EXPANSION_DRAFT, conditions);
};

const getFailedVoteText = (
	numTeams: number,
	result: ReturnType<typeof getVoteResult>,
) => {
	const who =
		numTeams > 1 ? `${numTeams} expansion teams` : "An expansion team";
	return `${who} wanted to join the league, but they lost the vote ${result.against}-${result.for}.`;
};

const logFailedVote = async (
	numTeams: number,
	result: ReturnType<typeof getVoteResult>,
) => {
	logEvent({
		text: getFailedVoteText(numTeams, result),
		type: "teamExpansion",
		tids: [],
		showNotification: false,
		score: 20,
	});

	await clearAutoExpand();
};

type VoteOptions = { override: boolean; userVote: boolean };

const expandVote = async (
	{ override, userVote }: VoteOptions,
	conditions: Conditions,
) => {
	const autoExpand = g.get("autoExpand");
	assertDefined(autoExpand);

	const result = getVoteResult(userVote, override);

	if (result.for > result.against) {
		await startExpansionDraft(autoExpand.abbrevs, conditions);
	} else {
		await logFailedVote(autoExpand.abbrevs.length, result);
	}

	await updatePlayMenu();
	await toUI("realtimeUpdate", [["team"]]);
	return result;
};

export default expandVote;
