import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	Panel,
	Table,
	TextLink,
	useColumnSort,
	usePages,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import { isFutureScheduledEvent } from "../../../common/scheduledEvents.ts";
import { scheduledEventColumns } from "./columns.tsx";
import { DeleteDialog } from "./DeleteDialog.tsx";
import { AddEventMenu, BulkDeleteMenu } from "./EventMenus.tsx";
import ScheduledEventEditor from "./ScheduledEventEditor.tsx";
import { useScheduledEventsState } from "./useScheduledEventsState.ts";

const PAGE_SIZE = 50;

const godModeNote = () =>
	richInline(copy.scheduledEvents.godModeNote, {
		link: (
			<TextLink href={helpers.leagueUrl(["god_mode"])}>
				{copy.scheduledEvents.godMode}
			</TextLink>
		),
	});

const ScheduledEvents = (props: View<"scheduledEvents">) => {
	const { current, scheduledEvents } = props;
	const { godMode, teamInfoCache } = useLocal(["godMode", "teamInfoCache"]);
	const state = useScheduledEventsState();

	const columns = scheduledEventColumns({
		all: scheduledEvents,
		// Events not in the future will never be processed, so there's no point in editing them
		editBlock: (event) => {
			if (!godMode) {
				return copy.terms.unavailable.godMode;
			}
			return isFutureScheduledEvent(event, current)
				? undefined
				: copy.scheduledEvents.unavailable.past;
		},
		onDelete: (id) => {
			void state.requestDelete(id);
		},
		onEdit: (event) => {
			state.setEditing({ type: event.type, event });
		},
		teamInfoCache,
	});
	const { sort, rows } = useColumnSort(
		scheduledEvents,
		columns,
		{ key: "season", dir: "asc" },
		"events",
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, "", "events");

	return (
		<ExplorerLayout
			header={{
				title: copy.scheduledEvents.pageTitle,
				meta: godMode ? copy.scheduledEvents.detail : godModeNote(),
				facts: [
					{
						label: copy.scheduledEvents.panelTitle,
						value: scheduledEvents.length,
					},
				],
				actions: (
					<>
						{scheduledEvents.length > 0 ? <BulkDeleteMenu /> : null}
						<AddEventMenu
							disabled={!godMode}
							onAdd={(type) => {
								state.setEditing({ type, event: undefined });
							}}
						/>
					</>
				),
			}}
		>
			<Panel flush>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(event) => event.id}
					sort={sort}
					empty={copy.scheduledEvents.none}
				/>
				{pager}
			</Panel>

			{state.editing ? (
				<ScheduledEventEditor
					{...props}
					editing={state.editing}
					onClose={() => {
						state.setEditing(undefined);
					}}
				/>
			) : null}

			<DeleteDialog
				pending={state.pendingDelete}
				onClose={() => {
					state.setPendingDelete(undefined);
				}}
			/>
		</ExplorerLayout>
	);
};

export default ScheduledEvents;
