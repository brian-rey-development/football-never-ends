import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import { Bullet } from "@fne/ui";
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
			return <span>{targetText(o, data)}</span>;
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

// Three cells a row, which the zone's grid lays out as name, figure and measure, with the status under the name so a narrow screen keeps every column
export const ObjectiveRows = ({ data }: { data: Objectives }) => (
	<dl className="st-rows">
		{data.list.map((o) => (
			<div key={o.kind} className="st-row">
				<dt title={tipOf(o)}>
					{labelOf(o)}
					<p className="st-muted">{statusOf(o)}</p>
				</dt>
				<dd className="st-figure">
					<Figure o={o} data={data} />
				</dd>
				<dd>
					<Measure o={o} data={data} />
				</dd>
			</div>
		))}
	</dl>
);
