import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import type { View } from "@fne/contract";
import { Table, SectionHeading, TextLink, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import {
	labelOf,
	payrollText,
	profitText,
	progressText,
	statusOf,
	tipOf,
	type Objectives,
} from "../Staff/objectiveText.ts";

export type Goals = NonNullable<View<"leagueDashboard">["ownerGoals"]>;

const text = copy.leagueDashboard.ownerGoals;

const playoffTarget = (
	o: Extract<OwnerObjective, { kind: "playoffRounds" }>,
	data: Objectives,
) => {
	if (o.target === 0) {
		return text.spot;
	}
	if (o.target === data.numPlayoffRounds - 1) {
		return text.titleGame;
	}
	return fill(text.rounds, { n: o.target });
};

// The ask without its label, since the row already names the goal
const targetOf = (o: OwnerObjective, data: Objectives): string => {
	switch (o.kind) {
		case "payroll":
			return fill(text.atMost, { amount: payrollText(o.target) });
		case "profit":
			return fill(text.atLeast, { amount: profitText(o.target) });
		case "keepPlayer":
			return o.name;
		case "playoffRounds":
			return playoffTarget(o, data);
		default:
			return String(o.target);
	}
};

// A goal still open says nothing, so the column appears once a season has been judged
const judgedStatus = (o: OwnerObjective) =>
	o.met === undefined ? "" : statusOf(o);

const columnsFor = (data: Objectives): Column<OwnerObjective>[] => [
	{
		key: "goal",
		label: text.goal,
		align: "left",
		cell: (o) => <span title={tipOf(o)}>{labelOf(o)}</span>,
	},
	{
		key: "target",
		label: text.target,
		align: "left",
		cell: (o) => targetOf(o, data),
	},
	{
		key: "now",
		label: text.now,
		cell: (o) => progressText(o, data),
	},
	{ key: "status", label: text.status, cell: judgedStatus },
];

// What the owner asked for this season and where the team stands, one row per goal
export const OwnerGoals = ({ goals }: { goals: Goals }) => (
	<>
		<SectionHeading>{text.title}</SectionHeading>
		<Table
			dense
			hideEmptyColumns
			columns={columnsFor(goals)}
			rows={goals.list}
			rowKey={(o) => o.kind}
		/>
		<TextLink href={helpers.leagueUrl(["staff"])}>{text.open}</TextLink>
	</>
);
