import { PHASE } from "../../../common/constants.ts";
import getRookieSalaries from "./getRookieSalaries.ts";
import { getRookieSalary } from "./getRookieSalary.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { FlatContractInfo } from "../../../common/types/contract.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { Player } from "../../../common/types/player.ts";
import { addContract, createContract } from "../contract/index.ts";
import getRookieContractLength from "./getRookieContractLength.ts";
import { last } from "@fne/kernel";
import { canBeDrafted } from "./canBeDrafted.ts";
import { ratingsAtDraft } from "../player/ratingsAtDraft.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import genJerseyNumber from "../player/genJerseyNumber.ts";
import setContractDemand from "../player/setContractDemand.ts";
import setJerseyNumber from "../player/setJerseyNumber.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";

type ExpansionDraft = GameAttributesLeague["expansionDraft"];
type ExpansionDraftInProgress = Extract<ExpansionDraft, { phase: "draft" }>;

type RatingsAtDraft = Pick<
	ReturnType<typeof ratingsAtDraft>,
	"pot" | "ovr" | "skills"
>;

const toDraftInfo = (dp: DraftPick, atDraft: RatingsAtDraft) => ({
	round: dp.round,
	pick: dp.pick,
	tid: dp.tid,
	year: g.get("season"),
	originalTid: dp.originalTid,
	pot: atDraft.pot,
	ovr: atDraft.ovr,
	skills: atDraft.skills,
	dpid: dp.dpid,
});

const recordFantasyDraftResult = (
	p: Player,
	dp: DraftPick,
	prevTid: number,
) => {
	const fakeP = {
		...helpers.deepCopy(p),

		// These are only used for expansion draft UI, not fantasy draft
		prevTid,
		prevAbbrev: g.get("teamInfoCache")[prevTid]?.abbrev,
	};

	fakeP.draft = toDraftInfo(dp, last(p.ratings));
	local.fantasyDraftResults.push(fakeP);
};

const setDraftInfo = (p: Player, dp: DraftPick) => {
	const atDraft = ratingsAtDraft({
		...p,
		draft: { ...p.draft, year: g.get("season") },
	});
	p.draft = toDraftInfo(dp, atDraft);
};

// No contract yet, just an expiring contract demand, so he will have to sign a contract in the re-signing phase
const requestExpiringContract = (p: Player) => {
	setContractDemand(p, {
		amount: g.get("minContract"),
		exp: g.get("season"),
	});
};

const autoSignRookie = (
	p: Player,
	dp: DraftPick,
	contractDemand: FlatContractInfo,
) => {
	contractDemand.exp += getRookieContractLength(dp.round);
	addContract(
		p,
		createContract({
			contract: contractDemand,
			type: "rookie",
			draftRound: dp.round,
		}),
	);
};

const assignRookieContract = (p: Player, dp: DraftPick) => {
	if (!g.get("draftPickAutoContract")) {
		requestExpiringContract(p);
		return;
	}

	const contractDemand: FlatContractInfo = {
		amount: getRookieSalary(dp, getRookieSalaries()),
		exp: g.get("season"),
		rookie: true,
	};

	if (g.get("salaryCapType") === "hard") {
		// In a hard cap, he will have to sign a contract in the re-signing phase, in case it would go over the cap
		setContractDemand(p, contractDemand);
	} else {
		// Auto sign in soft/no cap
		autoSignRookie(p, dp, contractDemand);
	}
};

// Players who were free agents before a fantasy draft sign their contract demand. Everyone else keeps his contract.
const assignDraftContract = (
	p: Player,
	dp: DraftPick,
	fantasyOrExpansionDraft: boolean,
) => {
	if (!fantasyOrExpansionDraft) {
		assignRookieContract(p, dp);
		return;
	}

	if (p.contractDemand) {
		const contract = p.contractDemand;
		addContract(p, createContract({ contract, type: "unknown" }));
	}
};

const getPickNum = (dp: DraftPick, expansionDraft: ExpansionDraft) =>
	dp.pick +
	(dp.round - 1) *
		(g.get("phase") === PHASE.EXPANSION_DRAFT &&
		expansionDraft.phase === "draft"
			? expansionDraft.expansionTids.length
			: g.get("numActiveTeams"));

const getDraftName = () =>
	g.get("phase") === PHASE.FANTASY_DRAFT
		? `${g.get("season")} fantasy draft`
		: g.get("phase") === PHASE.EXPANSION_DRAFT
			? `${g.get("season")} expansion draft`
			: `<a href="${helpers.leagueUrl([
					"draft_history",
					g.get("season"),
				])}">${g.get("season")} draft</a>`;

const getDraftScore = (pickNum: number) => {
	if (pickNum === 1) {
		return 20;
	}
	if (pickNum <= 5) {
		return 10;
	}
	return 0;
};

const recordExpansionPick = async (
	expansionDraft: ExpansionDraftInProgress,
	prevTid: number,
	pid: number,
) => {
	const { numPerTeamDrafted, availablePids } = expansionDraft;

	await setGameAttributes({
		expansionDraft: {
			...expansionDraft,
			numPerTeamDrafted: {
				...numPerTeamDrafted,
				[prevTid]: (numPerTeamDrafted?.[prevTid] ?? 0) + 1,
			},
			availablePids: availablePids.filter((pid2) => pid !== pid2),
		},
	});
};

const getDraftPickText = (p: Player, dp: DraftPick, pickNum: number) => {
	const teamInfo = g.get("teamInfoCache")[dp.tid];
	const rosterUrl = helpers.leagueUrl([
		"roster",
		`${teamInfo?.abbrev}_${dp.tid}`,
		g.get("season"),
	]);
	const playerUrl = helpers.leagueUrl(["player", p.pid]);
	const ordinalPick = helpers.ordinal(pickNum);

	return `The <a href="${rosterUrl}">${teamInfo?.name}</a> selected <a href="${playerUrl}">${p.firstName} ${p.lastName}</a> with the ${ordinalPick} pick in the ${getDraftName()}.`;
};

const logDraftPick = (
	p: Player,
	dp: DraftPick,
	pickNum: number,
	eventTids: number[],
) => {
	logEvent({
		type: "draft",
		text: getDraftPickText(p, dp, pickNum),
		showNotification: false,
		pids: [p.pid],
		tids: eventTids,
		score: getDraftScore(pickNum),
	});
};

// Add stats row if necessary (fantasy draft in ongoing season)
const addStatsRowIfNecessary = async (p: Player) => {
	const nextPhase = g.get("nextPhase");
	if (
		g.get("phase") === PHASE.FANTASY_DRAFT &&
		nextPhase !== undefined &&
		nextPhase <= PHASE.PLAYOFFS
	) {
		setJerseyNumber(p, await genJerseyNumber(p));
	}
};

const addDraftTransaction = (p: Player, pickNum: number) => {
	if (!p.transactions) {
		p.transactions = [];
	}
	p.transactions.push({
		season: g.get("season"),
		phase: g.get("phase"),
		tid: p.tid,
		type: "draft",
		pickNum,
	});
};

const autoSortUserRoster = async (dp: DraftPick) => {
	if (g.get("userTids").includes(dp.tid) && !g.get("spectator")) {
		const t = await idb.cache.teams.get(dp.tid);
		const onlyNewPlayers = t ? !t.keepRosterSorted : false;
		await rosterAutoSort(dp.tid, onlyNewPlayers);
	}
};

const applyDraftToPlayer = async (
	p: Player,
	dp: DraftPick,
	prevTid: number,
	expansionDraft: ExpansionDraft,
) => {
	const fantasyOrExpansionDraft =
		g.get("phase") === PHASE.FANTASY_DRAFT || expansionDraft.phase === "draft";

	if (fantasyOrExpansionDraft) {
		recordFantasyDraftResult(p, dp, prevTid);
	} else {
		setDraftInfo(p, dp);
	}

	assignDraftContract(p, dp, fantasyOrExpansionDraft);

	await addStatsRowIfNecessary(p);
};

/**
 * Select a player for the current drafting team.
 *
 * This can be called in response to the user clicking the "draft" button for a player, or by some other function like untilUserOrEnd.
 *
 * @memberOf core.draft
 * @param {object} dp Pick object, like from getOrder, that contains information like the team, round, etc.
 * @param {number} pid Integer player ID for the player to be drafted.
 * @return {Promise<boolean>} false if the player is not available to be drafted, like if the user double clicked on a player who was already picked.
 */
const loadPlayerToDraft = async (dp: DraftPick, pid: number) => {
	if (dp.pick <= 0) {
		console.log(dp);
		throw new Error(`Invalid draft pick number "${dp.pick}"`);
	}

	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}
	return canBeDrafted(p) ? p : undefined;
};

const moveToDraftingTeam = async (p: Player, dp: DraftPick) => {
	const prevTid = p.tid;
	p.tid = dp.tid;

	// Cache indexes only see a new team once the player is put back, and the jersey number lookup below reads the team's roster from an index
	await idb.cache.players.put(p);
	return prevTid;
};

const saveDraftedPlayer = async (
	p: Player,
	dp: DraftPick,
	prevTid: number,
	expansionDraft: ExpansionDraft,
) => {
	await applyDraftToPlayer(p, dp, prevTid, expansionDraft);

	const pickNum = getPickNum(dp, expansionDraft);

	addDraftTransaction(p, pickNum);

	await idb.cache.players.put(p);
	await idb.cache.draftPicks.delete(dp.dpid);

	return pickNum;
};

const announcePick = async (
	p: Player,
	dp: DraftPick,
	pickNum: number,
	prevTid: number,
	expansionDraft: ExpansionDraft,
) => {
	const eventTids = [p.tid];

	if (
		g.get("phase") === PHASE.EXPANSION_DRAFT &&
		expansionDraft.phase === "draft"
	) {
		await recordExpansionPick(expansionDraft, prevTid, p.pid);

		eventTids.push(prevTid);
	}

	logDraftPick(p, dp, pickNum, eventTids);
};

/**
 * Select a player for the current drafting team.
 *
 * This can be called in response to the user clicking the "draft" button for a player, or by some other function like untilUserOrEnd.
 *
 * @memberOf core.draft
 * @param {object} dp Pick object, like from getOrder, that contains information like the team, round, etc.
 * @param {number} pid Integer player ID for the player to be drafted.
 * @return {Promise<boolean>} false if the player is not available to be drafted, like if the user double clicked on a player who was already picked.
 */
export const selectPlayer = async (dp: DraftPick, pid: number) => {
	const p = await loadPlayerToDraft(dp, pid);
	if (!p) {
		return false;
	}

	local.undoLog.invalidate("transaction");

	const prevTid = await moveToDraftingTeam(p, dp);
	const expansionDraft = g.get("expansionDraft");
	const pickNum = await saveDraftedPlayer(p, dp, prevTid, expansionDraft);
	await announcePick(p, dp, pickNum, prevTid, expansionDraft);
	await autoSortUserRoster(dp);

	return true;
};
