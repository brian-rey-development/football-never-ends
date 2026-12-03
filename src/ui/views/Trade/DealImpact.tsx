import { rangeFromTuple } from "@fne/kernel";
import {
	Table,
	DivergingBar,
	TeamMark,
	type BarTone,
	type Column,
	type MarkTeam,
	Text,
} from "@fne/ui";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { copy } from "../../copy.ts";
import {
	MAX_STEPS,
	stepsText,
	type ImpactPlayer,
	type PositionChange,
} from "./impact.ts";

export type StarterOvrs = Record<string, number | undefined>;

export type ImpactTeam = { mark: MarkTeam; changes: PositionChange[] };

export type ImpactRow = PositionChange & { mark: MarkTeam };

const P = copy.trade.proposal;

const toneOf = (steps: number): BarTone =>
	steps > 0 ? "better" : steps < 0 ? "worse" : "grey";

const BestCell = ({
	player,
	starterOvr,
}: {
	player: ImpactPlayer | undefined;
	starterOvr: number | undefined;
}) =>
	player === undefined ? (
		<Text tone="muted">{copy.trade.impact.noPlayer}</Text>
	) : (
		<RoleCell
			range={rangeFromTuple(player.ovr, player.range)}
			starterOvr={starterOvr}
		/>
	);

const ChangeCell = ({ steps }: { steps: number }) => (
	<span className="tc-bar-cell">
		<span className="tr-bar">
			<DivergingBar value={steps} max={MAX_STEPS} tone={toneOf(steps)} />
		</span>
		<span className="tc-bar-value">{stepsText(steps)}</span>
	</span>
);

const columns = (starterOvrs: StarterOvrs): Column<ImpactRow>[] => [
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		cell: (row) => (
			<span className="tc-team-cell">
				<TeamMark team={row.mark} size="sm" />
				{row.mark.abbrev}
			</span>
		),
	},
	{ key: "pos", ...copy.terms.pos, align: "left", cell: (row) => row.pos },
	{
		key: "now",
		label: P.current,
		align: "left",
		cell: (row) => (
			<BestCell player={row.before} starterOvr={starterOvrs[row.pos]} />
		),
	},
	{
		key: "after",
		label: P.projected,
		align: "left",
		fill: true,
		cell: (row) => (
			<BestCell player={row.after} starterOvr={starterOvrs[row.pos]} />
		),
	},
	{
		key: "change",
		...copy.trade.impact.change,
		cell: (row) => <ChangeCell steps={row.steps} />,
	},
];

// A position whose best player stays the same grade was not really touched, so only real moves are listed
export const impactRows = (teams: readonly ImpactTeam[]): ImpactRow[] =>
	teams.flatMap((team) =>
		team.changes
			.filter((change) => change.steps !== 0)
			.map((change) => ({ ...change, mark: team.mark })),
	);

// Every position the trade touches on either roster in one table, the team marked by its logo, best player now against after
export const ImpactTable = ({
	rows,
	starterOvrs,
}: {
	rows: ImpactRow[];
	starterOvrs: StarterOvrs;
}) => (
	<Table
		dense
		columns={columns(starterOvrs)}
		rows={rows}
		rowKey={(row) => `${row.mark.abbrev}-${row.pos}`}
	/>
);
