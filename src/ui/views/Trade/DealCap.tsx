import { MINUS_SIGN } from "@fne/kernel";
import { Table, DivergingBar, TeamLabel, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import type { CapState } from "./cap.ts";
import type { DealSide } from "./Proposal.tsx";
import { moneyMillions } from "../../components/domain/money.ts";

const P = copy.trade.proposal;

const signed = (amount: number) => {
	if (amount > 0) {
		return `+${moneyMillions(amount)}`;
	}
	return amount < 0
		? `${MINUS_SIGN}${moneyMillions(-amount)}`
		: moneyMillions(amount);
};

const spaceOf = (cap: CapState, when: "before" | "after") =>
	cap.cap === undefined ? 0 : cap.cap - cap[when];

// Cap space drawn from zero, the real constraint: room runs right, an overage runs left in red, on one scale for both teams and both moments
const SpaceCell = ({ space, max }: { space: number; max: number }) => (
	<span className="tc-bar-cell">
		<span className="tr-bar">
			<DivergingBar
				value={space}
				max={max}
				tone={space < 0 ? "worse" : "grey"}
			/>
		</span>
		<span className={space < 0 ? "tc-bar-value ds-worse" : "tc-bar-value"}>
			{moneyMillions(space)}
		</span>
	</span>
);

const payrollColumns: Column<DealSide>[] = [
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		fill: true,
		cell: (side) => <TeamLabel team={side.mark} name={side.name} />,
	},
	{
		key: "now",
		...P.currentPayroll,
		cell: (side) => moneyMillions(side.cap.before),
	},
	{
		key: "change",
		...P.payrollChange,
		cell: (side) => signed(side.cap.after - side.cap.before),
	},
	{
		key: "after",
		...P.projectedPayroll,
		cell: (side) => <strong>{moneyMillions(side.cap.after)}</strong>,
	},
];

const spaceColumns = (max: number): Column<DealSide>[] => [
	{
		key: "spaceNow",
		...P.currentCapSpace,
		cell: (side) => <SpaceCell space={spaceOf(side.cap, "before")} max={max} />,
	},
	{
		key: "spaceAfter",
		...P.projectedCapSpace,
		cell: (side) => <SpaceCell space={spaceOf(side.cap, "after")} max={max} />,
	},
];

const largestSpace = (sides: readonly DealSide[]) =>
	Math.max(
		...sides.flatMap((side) =>
			[spaceOf(side.cap, "before"), spaceOf(side.cap, "after")].map(Math.abs),
		),
	);

// Both teams' payroll and cap space in one table, one row each, so the reader compares across a row instead of across the page
export const CapTable = ({ sides }: { sides: [DealSide, DealSide] }) => {
	const capped = sides[0].cap.cap !== undefined;
	const columns = capped
		? [...payrollColumns, ...spaceColumns(largestSpace(sides))]
		: payrollColumns;
	return (
		<Table
			dense
			columns={columns}
			rows={sides}
			rowKey={(side) => side.mark.abbrev || side.name}
		/>
	);
};
