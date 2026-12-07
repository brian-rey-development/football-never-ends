import { copy, fill } from "../../copy.ts";
import { type LineupSlot, rangeLabel } from "@fne/football";
import { Table, WorkspacePane, type Column } from "@fne/ui";
import { SlotAbility } from "../Player/Fit.tsx";
import { SIDE_LABEL, isOutOfPosition } from "./model.ts";

const playerText = (slot: LineupSlot) => {
	const notes = [
		isOutOfPosition(slot) ? slot.listedPos : undefined,
		slot.injured ? copy.depth.injuredNote : undefined,
	].filter((note) => note !== undefined);
	return notes.length > 0
		? fill(copy.depth.lineupPlayer, {
				name: slot.name,
				notes: notes.join(", "),
			})
		: slot.name;
};

const abilityCell = (slot: LineupSlot) => {
	if (!slot.ability) {
		return "";
	}
	return slot.reference === undefined ? (
		rangeLabel(slot.ability)
	) : (
		<SlotAbility row={slot.ability} reference={slot.reference} />
	);
};

const COLUMNS: Column<LineupSlot>[] = [
	{
		key: "slot",
		label: copy.depth.columns.slot,
		align: "left",
		cell: (slot) => slot.slot,
	},
	{
		key: "player",
		label: copy.depth.columns.starter,
		align: "left",
		cell: (slot) =>
			slot.pid === undefined ? copy.depth.columns.empty : playerText(slot),
	},
	{
		key: "ability",
		label: copy.terms.ability.label,
		align: "left",
		cell: abilityCell,
	},
];

// Every starting slot on one list, so a weak spot anywhere in the lineup shows while one position is being ordered
export const Lineup = ({
	lineup,
	active,
	onSelect,
}: {
	lineup: LineupSlot[];
	active: string;
	onSelect: (pos: string) => void;
}) => (
	<WorkspacePane title={copy.depth.lineup}>
		<Table
			dense
			columns={COLUMNS}
			rows={lineup}
			rowKey={(slot) => slot.slot}
			groupOf={(slot) => ({ key: slot.side, label: SIDE_LABEL[slot.side] })}
			selection={{
				isSelected: (slot) => slot.pos === active,
				onSelect: (slot) => onSelect(slot.pos),
			}}
		/>
	</WorkspacePane>
);
