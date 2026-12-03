import { PHASE } from "../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { canReleasePlayers } from "../../common/transactionPhases.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import { actualPhase } from "../util/actualPhase.ts";
import { getContractSummaryOrThrow } from "../core/contract/index.ts";
import { recomputeLocalUITeamOvrs } from "../util/recomputeLocalUITeamOvrs.ts";
import { normalizeContractDemands } from "../core/freeAgents/normalizeContractDemands.ts";
import release from "../core/player/release.ts";
import rosterAutoSort from "../core/team/rosterAutoSort.ts";

const autoSortRoster = async ({
	pos,
	tids,
}: {
	pos?: string;
	tids?: number[];
} = {}) => {
	const tids2 = tids ?? [g.get("userTid")];

	const position = POSITIONS.find((position2) => position2 === pos);
	for (const tid of tids2) {
		await rosterAutoSort(tid, false, position);
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const clearInjuries = async (pids: number[] | "all") => {
	const players = (
		pids === "all"
			? await idb.cache.players.getAll()
			: await idb.merged.players.getAll({ pids })
	).filter((p) => p.injury.gamesRemaining > 0);

	for (const p of players) {
		// Adjust injuries log
		const lastInjuriesEntry = p.injuries.at(-1);
		if (lastInjuriesEntry?.type === p.injury.type) {
			lastInjuriesEntry.games -= p.injury.gamesRemaining;
			if (lastInjuriesEntry.games <= 0) {
				// Injury was cleared before any days were simmed
				p.injuries.pop();
			}
		}

		p.injury = {
			type: "Healthy",
			gamesRemaining: 0,
		};
	}
	await idb.cache.players.putAll(players);

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();
};

const releasePlayer = async ({ pids }: { pids: number[] }) => {
	if (pids.length === 0) {
		return;
	}

	const players = await idb.merged.players.getAll({ pids });
	if (players.length !== pids.length) {
		return "Player not found";
	}

	// Could happen if the UI hasn't updated yet after a player was released or traded
	const notOnTeam = players.filter((p) => p.tid !== g.get("userTid"));
	if (notOnTeam.length === 1) {
		const p = notOnTeam[0]!;
		return `${p.firstName} ${p.lastName} is no longer on your team.`;
	} else if (notOnTeam.length > 1) {
		return `${notOnTeam.length} players are no longer on your team.`;
	}

	const numPlayersOnRoster = (
		await idb.cache.players.indexGetAll("playersByTid", g.get("userTid"))
	).length;
	if (
		!canReleasePlayers({
			gameOver: g.get("gameOver"),
			minRosterSize: g.get("minRosterSize"),
			numPlayersOnRoster,
			numPlayersToRelease: players.length,
			otherTeamsWantToHire: g.get("otherTeamsWantToHire"),
			phase: g.get("phase"),
		})
	) {
		return "You're not allowed to release players now.";
	}

	const undoFunctions: (() => Promise<boolean>)[] = [];
	for (const p of players) {
		const justDrafted = helpers.justDrafted(
			{ draft: p.draft, contract: getContractSummaryOrThrow(p) },
			g.get("phase"),
			g.get("season"),
		);

		undoFunctions.push(await release(p, justDrafted));
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();

	// Purposely after realtimeUpdate, so the UI update happens without waiting for this to complete
	await normalizeContractDemands({
		type: "dummyExpiringContracts",
		pids,
	});

	return local.undoLog.add(async () => {
		const values = await Promise.all(undoFunctions.map((undo) => undo()));

		await toUI("realtimeUpdate", [["playerMovement"]]);
		await recomputeLocalUITeamOvrs();

		return values.every((value) => value === true);
	}, ["advanceDay", "leagueChange", "newPhase", "transaction"]);
};

const reorderDepthDrag = async ({
	pos,
	sortedPids,
}: {
	pos: string;
	sortedPids: number[];
}) => {
	const t = await idb.cache.teams.get(g.get("userTid"));
	if (!t) {
		throw new Error("Invalid tid");
	}
	const depth = t.depth;

	if (depth === undefined) {
		throw new Error("Missing depth");
	}

	if (Object.hasOwn(depth, pos)) {
		t.keepRosterSorted = false;

		// https://github.com/microsoft/TypeScript/issues/21732
		// @ts-expect-error
		depth[pos] = sortedPids;
		await idb.cache.teams.put(t);
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

const updateKeepRosterSorted = async ({
	tid,
	keepRosterSorted,
}: {
	tid: number;
	keepRosterSorted: boolean;
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	t.keepRosterSorted = keepRosterSorted;
	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["team"]]);
};

const updatePlayThroughInjuries = async ({
	tid,
	value,
	playoffs,
}: {
	tid: number;
	value: number;
	playoffs?: boolean;
}) => {
	const index = playoffs ? 1 : 0;

	const t = await idb.cache.teams.get(tid);
	if (t) {
		t.playThroughInjuries[index] = value;
		await idb.cache.teams.put(t);

		// So roster re-renders, which is needed to maintain state on mobile when the panel is closed
		await toUI("realtimeUpdate", [["playerMovement"]]);

		const phase = actualPhase();
		if (
			(!playoffs &&
				(phase === PHASE.REGULAR_SEASON ||
					phase === PHASE.AFTER_TRADE_DEADLINE)) ||
			(playoffs && phase === PHASE.PLAYOFFS)
		) {
			await recomputeLocalUITeamOvrs();
		}
	}
};

export const rosterApi = {
	autoSortRoster,
	reorderDepthDrag,
	updateKeepRosterSorted,
	updatePlayThroughInjuries,
	releasePlayer,
	clearInjuries,
};

type RosterApi = typeof rosterApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends RosterApi {}
}
