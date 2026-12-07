import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import { Table, Text, Tip, type Column, type TextTone } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	askOf,
	labelOf,
	paceOf,
	progressText,
	standingOf,
	tipOf,
	type Objectives,
	type Standing,
} from "./objectiveText.ts";

const TEXT = copy.staff.objectives;
const PACE = "pace";

const TONE: Record<Standing, TextTone> = {
	met: "better",
	missed: "worse",
	onTrack: "better",
	offTrack: "worse",
	open: "muted",
};

const nameOf = (o: OwnerObjective) => {
	const tip = tipOf(o);
	return tip ? <Tip tip={tip}>{labelOf(o)}</Tip> : labelOf(o);
};

const currentOf = (o: OwnerObjective, data: Objectives) => {
	const text = progressText(o, data);
	return text === "" ? <Text tone="muted">{TEXT.pending}</Text> : text;
};

const columnsFor = (data: Objectives): Column<OwnerObjective>[] => [
	{
		key: "objective",
		label: TEXT.columns.objective,
		align: "left",
		fill: true,
		cell: nameOf,
	},
	{
		key: "target",
		label: TEXT.columns.target,
		align: "right",
		cell: (o) => askOf(o, data),
	},
	{
		key: "current",
		label: TEXT.columns.current,
		align: "right",
		cell: (o) => currentOf(o, data),
	},
	{
		key: PACE,
		label: TEXT.columns.pace,
		tip: TEXT.columns.paceTip,
		align: "right",
		cell: (o) => paceOf(o, data) ?? "",
	},
	{
		key: "status",
		label: TEXT.columns.status,
		align: "left",
		cell: (o) => {
			const standing = standingOf(o, data);
			return <Text tone={TONE[standing]}>{TEXT.standing[standing]}</Text>;
		},
	},
];

// What the owner asked for this season, one row per objective with its target, where the team stands and whether it is on track. Compact drops the pace for a narrow column
export const ObjectivesTable = ({
	data,
	compact,
}: {
	data: Objectives;
	compact?: boolean;
}) => (
	<Table
		columns={columnsFor(data).filter((c) => !compact || c.key !== PACE)}
		rows={data.list}
		rowKey={(o) => o.kind}
		hideEmptyColumns
	/>
);
