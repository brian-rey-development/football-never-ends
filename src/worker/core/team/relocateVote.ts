import getTeamInfos from "../../../common/getTeamInfos.ts";
import { randInt } from "../../../common/random.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import { toUI } from "../../util/toUI.ts";
import logEvent from "../../util/logEvent.ts";
import helpers from "../../util/helpers.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { Team } from "../../../common/types/team.ts";
import { assertDefined } from "../../../common/utils.ts";
import { getTeamInfoCache } from "./getTeamInfoCache.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const runVote = (userVote: boolean, numActiveTeams: number) => {
	const votesFor = randInt(0, numActiveTeams - 1) + (userVote ? 1 : 0);
	return { for: votesFor, against: numActiveTeams - votesFor };
};

export const getVoteResult = (userVote: boolean, override: boolean) => {
	const numActiveTeams = g.get("numActiveTeams");
	const disagrees = (r: { for: number; against: number }) =>
		r.for > r.against !== userVote;

	let result = runVote(userVote, numActiveTeams);

	// If vote disagreed with user, try again! Just for fun.
	if (disagrees(result)) {
		result = runVote(userVote, numActiveTeams);
	}

	while (override && disagrees(result)) {
		result = runVote(userVote, numActiveTeams);
	}

	return result;
};

type NewTeamInfo = ReturnType<typeof getTeamInfos>[number];
type AutoRelocate = NonNullable<GameAttributesLeague["autoRelocate"]>;

const applyRelocation = async (
	t: Team,
	newTeam: NewTeamInfo,
	rebrandTeam: boolean,
) => {
	t.abbrev = newTeam.abbrev;
	t.region = newTeam.region;
	t.pop = newTeam.pop;

	if (rebrandTeam) {
		t.jersey = newTeam.jersey;
		t.name = newTeam.name;
		t.imgURL = newTeam.imgURL;
		t.imgURLSmall = newTeam.imgURLSmall;
		t.colors = newTeam.colors;
	}

	await idb.cache.teams.put(t);
};

const applyRealignment = async (realigned: number[][]) => {
	const divs = g.get("divs");
	for (const [div, tids] of Iterator.zip([divs, realigned], {
		mode: "strict",
	})) {
		for (const tid of tids) {
			const t = await idb.cache.teams.get(tid);
			if (t) {
				t.cid = div.cid;
				t.did = div.did;
				await idb.cache.teams.put(t);
			}
		}
	}
};

const rosterUrl = (t: Team) =>
	helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`, g.get("season")]);

type VoteResult = ReturnType<typeof getVoteResult>;

const getSuccessfulVoteText = (
	t: Team,
	newTeam: NewTeamInfo,
	result: VoteResult,
) =>
	`The ${t.region} ${t.name} are now the <a href="${rosterUrl(t)}">${newTeam.region} ${newTeam.name}</a> after a successful ${result.for}-${result.against} vote.`;

type RelocateOptions = {
	override: boolean;
	realign: boolean;
	rebrandTeam: boolean;
	userVote: boolean;
};

type SuccessfulVoteInputs = Pick<RelocateOptions, "realign" | "rebrandTeam"> & {
	t: Team;
	newTeam: NewTeamInfo;
	autoRelocate: AutoRelocate;
	result: VoteResult;
};

const handleSuccessfulVote = async (inputs: SuccessfulVoteInputs) => {
	const { t, newTeam, autoRelocate } = inputs;
	const eventText = getSuccessfulVoteText(t, newTeam, inputs.result);

	await applyRelocation(t, newTeam, inputs.rebrandTeam);

	const realigned = autoRelocate.realigned;
	if (inputs.realign && realigned) {
		await applyRealignment(realigned);
	}

	const teams = await idb.cache.teams.getAll();
	await setGameAttributes({
		teamInfoCache: getTeamInfoCache(teams),
	});

	return eventText;
};

const getFailedVoteText = (t: Team, newTeam: NewTeamInfo, result: VoteResult) =>
	`The <a href="${rosterUrl(t)}">${t.region} ${t.name}</a> wanted to move to ${newTeam.region}, but they lost the vote ${result.against}-${result.for}.`;

const loadRelocatingTeam = async (autoRelocate: AutoRelocate) => {
	const t = await idb.cache.teams.get(autoRelocate.tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	const newTeam = getTeamInfos([
		{
			tid: t.tid,
			cid: -1,
			did: -1,
			abbrev: autoRelocate.abbrev,
		},
	])[0]!;

	return { t, newTeam };
};

const getOutcomeText = async (inputs: SuccessfulVoteInputs) =>
	inputs.result.for > inputs.result.against
		? await handleSuccessfulVote(inputs)
		: getFailedVoteText(inputs.t, inputs.newTeam, inputs.result);

const logRelocation = (tid: number, text: string) => {
	logEvent({
		text,
		type: "teamRelocation",
		tids: [tid],
		showNotification: false,
		score: 20,
	});
};

const relocateVote = async (options: RelocateOptions) => {
	const autoRelocate = g.get("autoRelocate");
	assertDefined(autoRelocate);

	const result = getVoteResult(options.userVote, options.override);
	const { t, newTeam } = await loadRelocatingTeam(autoRelocate);

	const inputs = { t, newTeam, autoRelocate, result, ...options };
	const eventText = await getOutcomeText(inputs);

	await setGameAttributes({ autoRelocate: undefined });
	await updatePlayMenu();
	await toUI("realtimeUpdate", [["team"]]);
	logRelocation(t.tid, eventText);

	return result;
};

export default relocateVote;
