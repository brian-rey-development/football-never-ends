import { useState } from "react";
import type { View } from "@fne/contract";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useLocal } from "../../util/local.ts";

type Props = View<"protectPlayers">;

const askToStart = (unused: string) =>
	confirm(unused, {
		okText: copy.protectPlayers.startDraft,
		cancelText: copy.protectPlayers.protectMore,
	});

const otherTeamHasUnused = (
	expansionDraft: Props["expansionDraft"],
	userTids: number[],
) =>
	userTids.some(
		(tid) =>
			!expansionDraft.expansionTids.includes(tid) &&
			expansionDraft.numProtectedPlayers -
				(expansionDraft.protectedPids[tid] ?? []).length >
				0,
	);

export const useProtectPlayersState = (props: Props) => {
	const { expansionDraft, players, nextPhase } = props;
	const [saving, setSaving] = useState(false);
	const { spectator, userTid, userTids } = useLocal([
		"spectator",
		"userTid",
		"userTids",
	]);
	const protectedPids = expansionDraft.protectedPids[userTid] ?? [];
	const maxCanProtect = Math.max(
		Math.min(
			expansionDraft.numProtectedPlayers,
			players.length - (expansionDraft.numPerTeam ?? 0),
		),
		0,
	);
	const numRemaining = maxCanProtect - protectedPids.length;
	const confirmedStart = () => {
		if (
			numRemaining > 0 &&
			protectedPids.length < players.length &&
			!spectator
		) {
			return askToStart(copy.protectPlayers.confirmUnused);
		}
		if (userTids.length > 1 && otherTeamHasUnused(expansionDraft, userTids)) {
			return askToStart(copy.protectPlayers.confirmUnusedMulti);
		}
		return Promise.resolve(true);
	};
	const start = async () => {
		if (saving) {
			return;
		}
		setSaving(true);
		if (!(await confirmedStart())) {
			setSaving(false);
			return;
		}
		await toWorker("main", "startExpansionDraft", undefined);
		realtimeUpdate([], helpers.leagueUrl(["draft"]));
	};
	const cancel = async () => {
		await toWorker("main", "cancelExpansionDraft", undefined);
		realtimeUpdate([], helpers.leagueUrl([]));
	};
	const protect = (pids: number[]) =>
		toWorker("main", "updateProtectedPlayers", {
			tid: userTid,
			protectedPids: pids,
		});
	const autoProtect = () => toWorker("main", "autoProtect", userTid);
	return {
		saving,
		spectator,
		userTid,
		protectedPids,
		numRemaining,
		upcomingFreeAgents: nextPhase !== undefined && nextPhase > PHASE.PLAYOFFS,
		start,
		cancel,
		protect,
		autoProtect,
	};
};

export type ProtectState = ReturnType<typeof useProtectPlayersState>;
