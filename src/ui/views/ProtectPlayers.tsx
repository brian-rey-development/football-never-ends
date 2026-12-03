import { copy, fill } from "../copy.ts";
import { toolPage } from "../components/ToolFrame.tsx";
import { scoutedOvrCell, scoutedPotCell } from "../../common/ratingRange.ts";
import { useState, type SubmitEvent, type ReactNode } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { realtimeUpdate } from "../util/realtimeUpdate.ts";
import { useLocal } from "../util/local.ts";
import type { View } from "@fne/contract";
import { DataTable } from "../components/DataTable/index.tsx";
import { PHASE } from "../../common/constants.ts";
import {
	wrappedContractAmount,
	wrappedContractExp,
} from "../components/contract.tsx";
import { wrappedPlayerNameLabels } from "../components/PlayerNameLabels.tsx";
import { wrappedSafeHtml } from "../components/SafeHtml.tsx";
import { confirm } from "../util/confirm.tsx";
import { getCols } from "../util/getCols.ts";
import { wrappedActionCell } from "../components/wrappedActionCell.ts";

const PlayerList = ({
	updateProtectedPids,
	numPerTeam,
	numRemaining,
	players,
	protectedPids,
	stats,
	tid,
	upcomingFreeAgentsText,
}: Pick<View<"protectPlayers">, "players" | "stats"> & {
	updateProtectedPids: (newProtectedPids: number[]) => void;
	numPerTeam: number;
	numRemaining: number;
	protectedPids: number[];
	tid: number;
	upcomingFreeAgentsText: ReactNode;
}) => {
	const { challengeNoRatings, gender } = useLocal([
		"challengeNoRatings",
		"gender",
	]);

	const cols = getCols([
		"",
		"Name",
		"Pos",
		"Age",
		"Ovr",
		"Pot",
		"Contract",
		"Exp",
		...stats.map((stat) => `stat:${stat}`),
		"Acquired",
	]);

	const rows = players.map((p) => {
		return {
			key: p.pid,
			data: [
				wrappedActionCell(
					<input
						className="form-check-input"
						type="checkbox"
						checked={protectedPids.includes(p.pid)}
						disabled={numRemaining <= 0 && !protectedPids.includes(p.pid)}
						onChange={() => {
							if (!protectedPids.includes(p.pid)) {
								updateProtectedPids([...protectedPids, p.pid]);
							} else {
								updateProtectedPids(
									protectedPids.filter((pid) => pid !== p.pid),
								);
							}
						}}
					/>,
				),
				wrappedPlayerNameLabels({
					pid: p.pid,
					injury: p.injury,
					jerseyNumber: p.jerseyNumber,
					skills: p.ratings.skills,
					defaultWatch: p.watch,
					firstName: p.firstName,
					firstNameShort: p.firstNameShort,
					lastName: p.lastName,
				}),
				p.ratings.pos,
				p.age,
				!challengeNoRatings ? scoutedOvrCell(p.ratings) : null,
				!challengeNoRatings ? scoutedPotCell(p.ratings) : null,
				wrappedContractAmount(p),
				wrappedContractExp(p),
				...stats.map((stat) => helpers.roundStat(p.stats[stat], stat)),
				{
					...wrappedSafeHtml(p.latestTransaction),
					sortValue: p.latestTransactionSeason,
				},
			],
			classNames: {
				"table-success": protectedPids.includes(p.pid),
			},
		};
	});

	return (
		<>
			<p>
				{fill(copy.protectPlayers.instructions, {
					pronoun: helpers.pronoun(gender, "him"),
				})}
			</p>
			{upcomingFreeAgentsText}
			<p>
				{fill(copy.protectPlayers.remaining, { count: numRemaining })}
				<br />
				{fill(copy.protectPlayers.maxSelected, { count: numPerTeam ?? "???" })}
			</p>
			<div className="d-flex gap-2">
				<button
					type="button"
					className="btn btn-primary"
					onClick={async () => {
						await toWorker("main", "autoProtect", tid);
					}}
				>
					{copy.protectPlayers.autoSelect}
				</button>
				<button
					type="button"
					className="btn btn-secondary"
					onClick={() => {
						updateProtectedPids([]);
					}}
				>
					{copy.protectPlayers.clear}
				</button>
			</div>
			<div>
				<DataTable
					cols={cols}
					defaultSort={[5, "desc"]}
					defaultStickyCols={window.mobile ? 1 : 2}
					name="ProtectPlayers"
					rows={rows}
					hideAllControls
					nonfluid
				/>
			</div>
		</>
	);
};

const ProtectPlayers = ({
	expansionDraft,
	expansionTeam,
	nextPhase,
	players,
	stats,
}: View<"protectPlayers">) => {
	const [saving, setSaving] = useState(false);

	useTitleBar({
		hideBar: true,
		title: copy.protectPlayers.title,
	});

	const { spectator, userTid, userTids } = useLocal([
		"spectator",
		"userTid",
		"userTids",
	]);

	const protectedPids = expansionDraft.protectedPids[userTid] ?? [];

	const maxNumCanProtect = Math.max(
		Math.min(
			expansionDraft.numProtectedPlayers,
			players.length - (expansionDraft.numPerTeam ?? 0),
		),

		// Make sure maxNumCanProtect is never negative
		0,
	);

	const numRemaining = maxNumCanProtect - protectedPids.length;

	const handleSubmit = async (event: SubmitEvent) => {
		event.preventDefault();

		if (saving) {
			return;
		}

		setSaving(true);

		if (
			numRemaining > 0 &&
			protectedPids.length < players.length &&
			!spectator
		) {
			const result = await confirm(copy.protectPlayers.confirmUnused, {
				okText: copy.protectPlayers.startDraft,
				cancelText: copy.protectPlayers.protectMore,
			});

			if (!result) {
				setSaving(false);
				return;
			}
		} else if (userTids.length > 1) {
			const expansionTids = expansionDraft.expansionTids;

			// Check other teams in multi team mode too
			for (const tid of userTids) {
				if (expansionTids.includes(tid)) {
					continue;
				}

				const protectedPids2 = expansionDraft.protectedPids[tid] ?? [];
				const numRemaining2 =
					expansionDraft.numProtectedPlayers - protectedPids2.length;
				if (numRemaining2 > 0) {
					const result = await confirm(copy.protectPlayers.confirmUnusedMulti, {
						okText: copy.protectPlayers.startDraft,
						cancelText: copy.protectPlayers.protectMore,
					});

					if (!result) {
						setSaving(false);
						return;
					}
					break;
				}
			}
		}

		await toWorker("main", "startExpansionDraft", undefined);
		realtimeUpdate([], helpers.leagueUrl(["draft"]));
	};

	const updateProtectedPids = async (newProtectedPids: number[]) => {
		await toWorker("main", "updateProtectedPlayers", {
			tid: userTid,
			protectedPids: newProtectedPids,
		});
	};

	const handleCancel = async () => {
		await toWorker("main", "cancelExpansionDraft", undefined);
		realtimeUpdate([], helpers.leagueUrl([]));
	};

	const upcomingFreeAgentsText =
		nextPhase !== undefined && nextPhase > PHASE.PLAYOFFS ? (
			<p>
				<span className="text-warning">
					{copy.protectPlayers.upcomingFreeAgents}
				</span>{" "}
				{copy.protectPlayers.upcomingFreeAgentsDrafted}
			</p>
		) : null;

	return (
		<>
			<form onSubmit={handleSubmit}>
				{expansionTeam ? (
					<>
						<p>{copy.protectPlayers.expansionTeam}</p>
						{upcomingFreeAgentsText}
						<p>
							{fill(copy.protectPlayers.maxSelected, {
								count: expansionDraft.numPerTeam ?? "???",
							})}
						</p>
					</>
				) : expansionDraft.numProtectedPlayers <= 0 ? (
					<>
						<p>{copy.protectPlayers.noProtected}</p>
						{upcomingFreeAgentsText}
					</>
				) : spectator ? (
					<p>{copy.protectPlayers.spectator}</p>
				) : (
					<PlayerList
						updateProtectedPids={updateProtectedPids}
						numPerTeam={expansionDraft.numPerTeam}
						numRemaining={numRemaining}
						players={players}
						protectedPids={protectedPids}
						stats={stats}
						tid={userTid}
						upcomingFreeAgentsText={upcomingFreeAgentsText}
					/>
				)}

				<button
					type="submit"
					className="btn btn-primary"
					disabled={(!expansionTeam && numRemaining < 0) || saving}
				>
					{copy.protectPlayers.startExpansionDraft}
				</button>

				<button
					type="button"
					className="btn btn-secondary ms-2"
					disabled={saving}
					onClick={handleCancel}
				>
					{copy.protectPlayers.cancelExpansionDraft}
				</button>
			</form>
		</>
	);
};

export default toolPage(ProtectPlayers, {
	context: copy.expansionDraft.title,
	title: copy.protectPlayers.title,
	details: [copy.protectPlayers.detail],
});
