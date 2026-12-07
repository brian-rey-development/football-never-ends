import { useState } from "react";
import type { View } from "@fne/contract";
import { PHASE } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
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

const useProtections = (props: Props) => {
	const { expansionDraft, players } = props;
	const { userTid } = useLocal(["userTid"]);
	const protectedPids = expansionDraft.protectedPids[userTid] ?? [];
	const maxCanProtect = Math.max(
		Math.min(
			expansionDraft.numProtectedPlayers,
			players.length - (expansionDraft.numPerTeam ?? 0),
		),
		0,
	);
	return {
		userTid,
		protectedPids,
		numRemaining: maxCanProtect - protectedPids.length,
	};
};

type Protections = ReturnType<typeof useProtections>;

const useConfirmedStart = (props: Props, held: Protections) => {
	const { spectator, userTids } = useLocal(["spectator", "userTids"]);
	const { numRemaining, protectedPids } = held;
	return () => {
		if (
			numRemaining > 0 &&
			protectedPids.length < props.players.length &&
			!spectator
		) {
			return askToStart(
				fill(copy.protectPlayers.confirmUnused, { count: numRemaining }),
			);
		}
		if (
			userTids.length > 1 &&
			otherTeamHasUnused(props.expansionDraft, userTids)
		) {
			return askToStart(copy.protectPlayers.confirmUnusedMulti);
		}
		return Promise.resolve(true);
	};
};

const startDraft = async () => {
	await toWorker("main", "startExpansionDraft", undefined);
	realtimeUpdate([], helpers.leagueUrl(["draft"]));
};

const cancelDraft = async () => {
	await toWorker("main", "cancelExpansionDraft", undefined);
	realtimeUpdate([], helpers.leagueUrl([]));
};

export const useProtectPlayersState = (props: Props) => {
	const [saving, setSaving] = useState(false);
	const { spectator } = useLocal(["spectator"]);
	const held = useProtections(props);
	const confirmedStart = useConfirmedStart(props, held);
	const start = async () => {
		if (saving) {
			return;
		}
		setSaving(true);
		if (await confirmedStart()) {
			await startDraft();
		} else {
			setSaving(false);
		}
	};
	const protect = (pids: number[]) =>
		toWorker("main", "updateProtectedPlayers", {
			tid: held.userTid,
			protectedPids: pids,
		});
	return {
		...held,
		saving,
		spectator,
		upcomingFreeAgents:
			props.nextPhase !== undefined && props.nextPhase > PHASE.PLAYOFFS,
		start,
		cancel: cancelDraft,
		protect,
		autoProtect: () => toWorker("main", "autoProtect", held.userTid),
	};
};

export type ProtectState = ReturnType<typeof useProtectPlayersState>;
