import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import { BarList, Bullet, Text, Tip, type BarRow } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	labelOf,
	payrollText,
	profitText,
	progressText,
	statusOf,
	targetText,
	tipOf,
	valueOf,
	type Objectives,
} from "./objectiveText.ts";

// The cap sets the scale, with room past it for a payroll over the line
const CAP_HEADROOM = 1.1;
// Room past a floor or a count target, so a team beyond it still shows on the bar
const TARGET_HEADROOM = 1.5;

const Measure = ({ o, data }: { o: OwnerObjective; data: Objectives }) => {
	const value = valueOf(o, data) ?? 0;
	const label = labelOf(o);
	switch (o.kind) {
		case "wins":
			return (
				<Bullet
					label={label}
					value={value}
					domain={[0, data.numGames]}
					target={o.target}
				/>
			);
		case "payroll":
			return (
				<Bullet
					label={label}
					value={value}
					domain={[0, data.salaryCap * CAP_HEADROOM]}
					target={o.target}
					format={payrollText}
				/>
			);
		case "profit":
			return (
				<Bullet
					label={label}
					value={Math.max(0, value)}
					domain={[0, Math.max(o.target * TARGET_HEADROOM, value)]}
					target={o.target}
					format={profitText}
				/>
			);
		case "youngStarts":
			return (
				<Bullet
					label={label}
					value={value}
					domain={[0, Math.max(o.target * TARGET_HEADROOM, value)]}
					target={o.target}
				/>
			);
		default:
			return <Text tone="sub">{targetText(o, data)}</Text>;
	}
};

const HAS_BAR: ReadonlySet<OwnerObjective["kind"]> = new Set([
	"wins",
	"payroll",
	"profit",
	"youngStarts",
]);

const Figure = ({ o, data }: { o: OwnerObjective; data: Objectives }) => {
	const progress = progressText(o, data);
	return (
		<>
			{progress === "" ? null : <strong>{progress}</strong>}
			{HAS_BAR.has(o.kind) ? <> {targetText(o, data)}</> : null}
		</>
	);
};

const nameOf = (o: OwnerObjective) => {
	const tip = tipOf(o);
	return tip ? <Tip tip={tip}>{labelOf(o)}</Tip> : labelOf(o);
};

const rowOf = (o: OwnerObjective, data: Objectives): BarRow => ({
	key: o.kind,
	label: nameOf(o),
	note: statusOf(o),
	bar: <Measure o={o} data={data} />,
	value: <Figure o={o} data={data} />,
});

// The status sits under the name, so a narrow screen keeps every column
export const ObjectiveRows = ({ data }: { data: Objectives }) => (
	<BarList
		rows={data.list.map((o) => rowOf(o, data))}
		label={copy.staff.objectives.listLabel}
		noteBelow
		head={{
			bar: copy.staff.objectives.measureHead,
			value: copy.staff.objectives.progressHead,
		}}
	/>
);
