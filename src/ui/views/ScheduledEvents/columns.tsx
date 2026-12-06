import { Button, Cluster, type Column } from "@fne/ui";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import { copy } from "../../copy.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { EventDetails } from "./EventDetails.tsx";
import {
	type AugmentedScheduledEvent,
	formatPhase,
	formatType,
} from "./common.tsx";

export type EventRow = AugmentedScheduledEvent;

const SEASON_STRIDE = 100;
const PHASE_OFFSET = 10;

type ColumnOptions = {
	all: EventRow[];
	editBlock: (event: EventRow) => string | undefined;
	onDelete: (id: number) => void;
	onEdit: (event: EventRow) => void;
	teamInfoCache: LocalStateUI["teamInfoCache"];
};

export const scheduledEventColumns = ({
	all,
	editBlock,
	onDelete,
	onEdit,
	teamInfoCache,
}: ColumnOptions): Column<EventRow>[] => [
	{
		key: "season",
		label: copy.scheduledEvents.columns.season,
		align: "left",
		ascendingFirst: true,
		sortValue: (e) => e.season * SEASON_STRIDE + e.phase + PHASE_OFFSET,
		cell: (e) => e.season,
	},
	{
		key: "phase",
		label: copy.scheduledEvents.columns.phase,
		align: "left",
		ascendingFirst: true,
		sortValue: (e) => e.phase,
		cell: (e) => formatPhase(e.phase),
	},
	{
		key: "type",
		label: copy.scheduledEvents.columns.type,
		align: "left",
		ascendingFirst: true,
		sortValue: (e) => formatType(e.type),
		cell: (e) => formatType(e.type),
	},
	{
		key: "details",
		label: copy.scheduledEvents.columns.details,
		align: "left",
		fill: true,
		wrap: true,
		cell: (e) => (
			<EventDetails all={all} current={e} teamInfoCache={teamInfoCache} />
		),
	},
	{
		key: "actions",
		label: copy.scheduledEvents.columns.actions,
		align: "left",
		cell: (e) => (
			<Cluster>
				<Button {...whenBlocked(editBlock(e))} onClick={() => onEdit(e)}>
					{copy.buttons.edit}
				</Button>
				<Button variant="danger" onClick={() => onDelete(e.id)}>
					{copy.buttons.delete}
				</Button>
			</Cluster>
		),
	},
];
