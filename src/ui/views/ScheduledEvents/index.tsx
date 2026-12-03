import { toolPage } from "../../components/ToolFrame.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { getCols } from "../../util/getCols.ts";
import { scheduledEventsCols } from "./columns.ts";
import { DataTable } from "../../components/DataTable/index.tsx";
import { Dropdown } from "react-bootstrap";
import { useState } from "react";
import { isFutureScheduledEvent } from "../../../common/scheduledEvents.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import {
	type AugmentedScheduledEvent,
	formatPhase,
	formatType,
	gameAttributeName,
} from "./common.tsx";
import ScheduledEventEditor, { type Editing } from "./ScheduledEventEditor.tsx";
import { PlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { useLocal } from "../../util/local.ts";
import { useAction } from "../../util/useAction.ts";
import { wrappedActionCell } from "../../components/wrappedActionCell.ts";
import { Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";

const teamInfoKey = (key: string) => {
	if (key === "region") {
		return "Region";
	}

	if (key === "name") {
		return "Name";
	}

	if (key === "pop") {
		return "Population";
	}

	if (key === "cid") {
		return "Conference";
	}

	if (key === "did") {
		return "Division";
	}

	if (key === "abbrev") {
		return "Abbrev";
	}

	if (key === "imgURL") {
		return "Logo URL";
	}

	if (key === "imgURLSmall") {
		return "Small Logo URL";
	}

	if (key === "jersey") {
		return "Jersey";
	}

	if (key === "stadiumCapacity") {
		return "Stadium Capacity";
	}

	if (key === "colors") {
		return "Colors";
	}

	return key;
};

const formatSeason = (scheduledEvent: AugmentedScheduledEvent) => {
	return (
		<>
			{scheduledEvent.season}
			<br />
			{formatPhase(scheduledEvent.phase)}
		</>
	);
};

const TeamNameBlock = ({
	all,
	current,
	teamInfoCache,
}: {
	all: AugmentedScheduledEvent[];
	current: AugmentedScheduledEvent;
	teamInfoCache: LocalStateUI["teamInfoCache"];
}) => {
	if (current.type !== "contraction" && current.type !== "teamInfo") {
		throw new Error("Invalid type");
	}

	const tid = current.info.tid;
	if (teamInfoCache[tid]) {
		const t = teamInfoCache[tid];
		return (
			<div>
				{t.region} {t.name}
				<br />
				{copy.scheduledEvents.teamId} {tid}
			</div>
		);
	}

	// Must be a team that doesn't exist yet, look in all
	let t;
	for (const scheduledEvent of all) {
		if (scheduledEvent.type === "expansionDraft") {
			for (const t2 of scheduledEvent.info.teams) {
				if (t2.tid === tid) {
					t = t2;
					break;
				}
			}
		}
		if (t) {
			break;
		}
	}

	if (t) {
		return (
			<div>
				{t.region} {t.name} {copy.scheduledEvents.futureExpansionTeam}
				<br />
				{copy.scheduledEvents.teamId} {t.tid}
			</div>
		);
	}

	return (
		<div className="text-danger">
			{copy.scheduledEvents.invalidTeam}
			<br />
			{copy.scheduledEvents.teamId} {tid}
		</div>
	);
};

const ViewEvent = ({
	all,
	current,
	teamInfoCache,
}: {
	all: AugmentedScheduledEvent[];
	current: AugmentedScheduledEvent;
	teamInfoCache: LocalStateUI["teamInfoCache"];
}) => {
	if (current.type === "contraction") {
		return (
			<TeamNameBlock
				all={all}
				current={current}
				teamInfoCache={teamInfoCache}
			/>
		);
	}

	if (current.type === "awards") {
		return current.info.awards.map((award) => award.shortName).join(", ");
	}

	if (current.type === "confsDivs") {
		const { confs, divs } = current.info;
		return (
			<ul className="list-unstyled mb-0">
				{confs.map((conf) => (
					<li key={conf.cid}>
						{conf.name}:{" "}
						{divs
							.filter((div) => div.cid === conf.cid)
							.map((div) => div.name)
							.join(", ")}
					</li>
				))}
			</ul>
		);
	}

	if (current.type === "expansionDraft") {
		return (
			<ul className="list-unstyled mb-0">
				{current.info.teams.map((t, i) => (
					<li className={i > 0 ? "mt-3" : undefined} key={i}>
						{t.region} {t.name}
						{t.tid !== undefined ? (
							<>
								<br />
								{copy.scheduledEvents.teamId} {t.tid}
							</>
						) : null}
					</li>
				))}
			</ul>
		);
	}

	if (current.type === "gameAttributes") {
		return (
			<table className="table table-nonfluid table-striped table-borderless table-sm">
				<tbody>
					{Object.entries(current.info).map(([key, value]) => {
						return (
							<tr key={key}>
								<td>{gameAttributeName(key)}</td>
								<td>
									{Array.isArray(value) ? JSON.stringify(value) : String(value)}
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		);
	}

	if (current.type === "teamInfo") {
		return (
			<>
				<TeamNameBlock
					all={all}
					current={current}
					teamInfoCache={teamInfoCache}
				/>
				<table className="table table-nonfluid table-striped table-borderless table-sm mt-3">
					<tbody>
						{Object.entries(current.info)
							.filter(([key]) => key !== "tid" && key !== "srID")
							.map(([key, value]) => {
								return (
									<tr key={key}>
										<td>{teamInfoKey(key)}</td>
										<td>
											{Array.isArray(value) ? JSON.stringify(value) : value}
										</td>
									</tr>
								);
							})}
					</tbody>
				</table>
			</>
		);
	}

	if (current.type === "retirePlayer" || current.type === "unretirePlayer") {
		return (
			<PlayerNameLabels
				pid={current.info.pid}
				skills={current.info.skills}
				legacyName={current.info.name}
			/>
		);
	}

	throw new Error("Invalid type");
};

const showDeleteUndoNotification = (undoKey: number, title: string) => {
	showUndoNotification({
		actionName: "delete",
		undoKey,
		title,
	});
};

const bulkDelete = (type: string) => async () => {
	const undoKey = await toWorker("main", "deleteScheduledEvents", type);

	if (undoKey !== undefined) {
		showDeleteUndoNotification(undoKey, copy.scheduledEvents.deletedMany);
	}
};

const deleteScheduledEvent = async (id: number) => {
	const { undoKey } = await toWorker("main", "deleteScheduledEvent", {
		dryRun: false,
		id,
	});

	if (undoKey !== undefined) {
		showDeleteUndoNotification(undoKey, copy.scheduledEvents.deletedOne);
	}
};

const EVENT_TYPES = [
	"confsDivs",
	"teamInfo",
	"contraction",
	"expansionDraft",
	"gameAttributes",
	"awards",
	"retirePlayer",
	"unretirePlayer",
] satisfies ScheduledEvent["type"][];

const ScheduledEvents = (props: View<"scheduledEvents">) => {
	const { current, scheduledEvents } = props;

	useTitleBar({
		hideBar: true,
		title: copy.scheduledEvents.pageTitle,
	});

	const { godMode, teamInfoCache } = useLocal(["godMode", "teamInfoCache"]);

	const [editing, setEditing] = useState<Editing | undefined>();

	// When deleting an event would change or delete other events, the user needs to confirm
	const [deleting, setDeleting] = useState<
		| {
				id: number;
				changes: string[];
		  }
		| undefined
	>();
	const { busy: deletingProcessing, run } = useAction();

	const deleteEvent = async (id: number) => {
		const { changes } = await toWorker("main", "deleteScheduledEvent", {
			dryRun: true,
			id,
		});

		if (changes.length > 0) {
			setDeleting({
				id,
				changes,
			});
			return;
		}

		await deleteScheduledEvent(id);
	};

	const cols = getCols(
		["Season", "Type", "", "Actions"],
		{
			"": {
				width: "100%",
			},
			Actions: {
				sortSequence: [],
			},
		},
		scheduledEventsCols,
	);

	const rows = scheduledEvents.map((scheduledEvent) => {
		// Events not in the future will never be processed, so there's no point in editing them
		const canEdit = godMode && isFutureScheduledEvent(scheduledEvent, current);

		return {
			key: scheduledEvent.id,
			data: [
				{
					value: formatSeason(scheduledEvent),
					searchValue: `${scheduledEvent.season} ${formatPhase(scheduledEvent.phase)}`,
					sortValue: `${scheduledEvent.season} ${scheduledEvent.phase} ${scheduledEvent.id}`,
				},
				formatType(scheduledEvent.type),
				wrappedActionCell(
					<ViewEvent
						all={scheduledEvents}
						current={scheduledEvent}
						teamInfoCache={teamInfoCache}
					/>,
				),
				wrappedActionCell(
					<div className="d-flex gap-2">
						<button
							className="btn btn-god-mode"
							disabled={!canEdit}
							onClick={() => {
								setEditing({
									type: scheduledEvent.type,
									event: scheduledEvent,
								});
							}}
							type="button"
						>
							{copy.buttons.edit}
						</button>
						<button
							className="btn btn-danger"
							onClick={async () => {
								await deleteEvent(scheduledEvent.id);
							}}
							type="button"
						>
							{copy.buttons.delete}
						</button>
					</div>,
				),
			],
		};
	});

	return (
		<>
			{!godMode ? (
				<p className="text-warning">
					{richInline(copy.scheduledEvents.godModeNote, {
						link: (
							<a href={helpers.leagueUrl(["god_mode"])}>
								{copy.scheduledEvents.godMode}
							</a>
						),
					})}
				</p>
			) : null}
			<div className="d-flex gap-2 mb-3">
				<Dropdown>
					<Dropdown.Toggle
						variant="god-mode"
						id="scheduled-events-add"
						disabled={!godMode}
					>
						{copy.scheduledEvents.addEvent}
					</Dropdown.Toggle>
					<Dropdown.Menu>
						{EVENT_TYPES.map((type) => (
							<Dropdown.Item
								key={type}
								onClick={() => {
									setEditing({
										type,
										event: undefined,
									});
								}}
							>
								{formatType(type)}
							</Dropdown.Item>
						))}
					</Dropdown.Menu>
				</Dropdown>
				{scheduledEvents.length > 0 ? (
					<Dropdown>
						<Dropdown.Toggle variant="danger" id="scheduled-events-bulk-delete">
							{copy.scheduledEvents.bulkDelete}
						</Dropdown.Toggle>
						<Dropdown.Menu>
							<Dropdown.Item onClick={bulkDelete("all")}>
								{copy.scheduledEvents.bulk.all}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("expansionDraft")}>
								{copy.scheduledEvents.bulk.expansionDraft}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("contraction")}>
								{copy.scheduledEvents.bulk.contraction}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("teamInfo")}>
								{copy.scheduledEvents.bulk.teamInfo}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("confs")}>
								{copy.scheduledEvents.bulk.confs}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("finance")}>
								{copy.scheduledEvents.bulk.finance}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("rules")}>
								{copy.scheduledEvents.bulk.rules}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("styleOfPlay")}>
								{copy.scheduledEvents.bulk.styleOfPlay}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("awards")}>
								{copy.scheduledEvents.bulk.awards}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("retirePlayer")}>
								{copy.scheduledEvents.bulk.retirePlayer}
							</Dropdown.Item>
							<Dropdown.Item onClick={bulkDelete("unretirePlayer")}>
								{copy.scheduledEvents.bulk.unretirePlayer}
							</Dropdown.Item>
						</Dropdown.Menu>
					</Dropdown>
				) : null}
			</div>

			{scheduledEvents.length === 0 ? (
				<p>{copy.scheduledEvents.none}</p>
			) : (
				<DataTable
					cols={cols}
					defaultSort={[0, "asc"]}
					name="ScheduledEvents"
					rows={rows}
				/>
			)}

			{editing ? (
				<ScheduledEventEditor
					{...props}
					editing={editing}
					onClose={() => {
						setEditing(undefined);
					}}
				/>
			) : null}

			<Dialog
				open={!!deleting}
				onClose={() => {
					setDeleting(undefined);
				}}
				size="sm"
				label={copy.dialogLabels.deleteScheduledEvent}
				footer={
					<>
						<button
							className="btn btn-secondary"
							type="button"
							disabled={deletingProcessing}
							onClick={() => {
								setDeleting(undefined);
							}}
						>
							{copy.buttons.cancel}
						</button>
						<button
							className="btn btn-danger"
							type="button"
							disabled={deletingProcessing}
							onClick={async () => {
								if (deleting) {
									await run(async () => {
										await deleteScheduledEvent(deleting.id);
										setDeleting(undefined);
									});
								}
							}}
						>
							{copy.buttons.delete}
						</button>
					</>
				}
			>
				<p>{copy.scheduledEvents.deletingChanges}</p>
				<ul className="mb-0">
					{deleting?.changes.map((change, i) => (
						<li key={i}>{change}</li>
					))}
				</ul>
			</Dialog>
		</>
	);
};

export default toolPage(ScheduledEvents, {
	context: "Tools",
	title: copy.scheduledEvents.pageTitle,
	details: [copy.scheduledEvents.detail],
});
