import type { ReactNode } from "react";
import type { TradePlayer } from "@fne/football";
import type { View } from "@fne/contract";
import {
	DealHead,
	DealSection,
	DealHalf,
	DealHalves,
	IconButton,
	OpenName,
	Table,
	Panel,
	Stack,
	TeamMark,
	TextButton,
	Tip,
	type Column,
	type MarkTeam,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy, fill } from "../../copy.ts";
import type { Toggle, TradePick } from "./Assets.tsx";
import type { CapState } from "./cap.ts";
import { CapTable } from "./DealCap.tsx";
import { DealFooter, type FooterProps } from "./DealFooter.tsx";
import { ImpactTable, impactRows } from "./DealImpact.tsx";
import type { PositionChange } from "./impact.ts";
import type { Side } from "./model.ts";
import { money } from "../../components/domain/money.ts";

export type { Status } from "./DealFooter.tsx";

type Summary = View<"trade">["summary"];

const P = copy.trade.proposal;

export type DealState = {
	asking: boolean;
	message: string | undefined;
	accepted: boolean;
	canUndo: boolean;
};

export type DealActions = {
	ask: () => void;
	propose: () => void;
	clear: () => void;
	undo: () => void;
	toggle: (side: Side) => Toggle;
};

// One team's half of the deal: who it is, what it receives from the other team, and where its payroll lands
export type DealSide = {
	mark: MarkTeam;
	name: string;
	shortName: string;
	sub: ReactNode;
	// The roster the received assets come from, which is the other team's
	from: Side;
	players: TradePlayer[];
	picks: Summary["teams"][number]["picks"];
	changes: PositionChange[];
	cap: CapState;
	toggle: Toggle;
};

type Line = {
	key: string;
	asset: ReactNode;
	pos?: string;
	role?: ReactNode;
	salary?: string;
	remove: () => void;
	removeLabel: string;
};

const RemoveButton = ({ line }: { line: Line }) => (
	<IconButton
		icon="close"
		variant="quiet"
		label={line.removeLabel}
		onClick={line.remove}
	/>
);

const playerLine = (
	p: TradePlayer,
	side: DealSide,
	inspect: (pid: number) => void,
	references: Record<string, number | undefined>,
): Line => ({
	key: `p${p.pid}`,
	asset: <OpenName onClick={() => inspect(p.pid)}>{p.name}</OpenName>,
	pos: p.pos,
	role: <RoleCell range={p.ovr} starterOvr={references[p.pos]} />,
	salary: money(p.amount),
	remove: () => side.toggle("pids", p.pid),
	removeLabel: fill(P.remove, { name: p.name }),
});

const pickLine = (
	dp: Pick<TradePick, "dpid" | "desc">,
	side: DealSide,
): Line => ({
	key: `d${dp.dpid}`,
	asset: <SafeHtml dirty={dp.desc} />,
	remove: () => side.toggle("dpids", dp.dpid),
	removeLabel: P.removePick,
});

const LINE_COLUMNS: Column<Line>[] = [
	{ key: "pos", ...copy.terms.pos, align: "left", cell: (l) => l.pos },
	{
		key: "asset",
		label: P.asset,
		align: "left",
		fill: true,
		cell: (l) => l.asset,
	},
	{
		key: "role",
		...copy.terms.currentRole,
		align: "left",
		cell: (l) => l.role,
	},
	{ key: "salary", ...copy.terms.salary, cell: (l) => l.salary },
	{
		key: "remove",
		label: <VisuallyHidden>{copy.trade.deal.remove}</VisuallyHidden>,
		cell: (l) => <RemoveButton line={l} />,
	},
];

const EmptySide = () => (
	<Stack gap="xs">
		<p>{P.empty}</p>
		<Text tone="sub" as="p">
			{P.emptyHint}
		</Text>
	</Stack>
);

const SideHead = ({ side }: { side: DealSide }) => (
	<DealHead
		media={<TeamMark team={side.mark} size="md" />}
		title={fill(P.receives, { name: side.shortName })}
		sub={side.sub}
	/>
);

const SideColumn = ({
	side,
	inspect,
	references,
}: {
	side: DealSide;
	inspect: (pid: number) => void;
	references: Record<string, number | undefined>;
}) => {
	const lines = [
		...side.players.map((p) => playerLine(p, side, inspect, references)),
		...side.picks.map((dp) => pickLine(dp, side)),
	];
	return (
		<DealHalf head={<SideHead side={side} />}>
			{lines.length === 0 ? (
				<EmptySide />
			) : (
				<Table
					dense
					columns={LINE_COLUMNS}
					rows={lines}
					rowKey={(line) => line.key}
				/>
			)}
		</DealHalf>
	);
};

export type ProposalProps = FooterProps & {
	sides: [DealSide, DealSide];
	references: Record<string, number | undefined>;
	inspect: (side: Side, pid: number) => void;
};

const Impact = ({ sides, references }: ProposalProps) => {
	const rows = impactRows(sides);
	return rows.length === 0 ? null : (
		<DealSection
			title={
				<Tip tip={copy.terms.rosterImpact.tip}>
					{copy.terms.rosterImpact.label}
				</Tip>
			}
		>
			<ImpactTable rows={rows} starterOvrs={references} />
		</DealSection>
	);
};

// Cap and roster figures say nothing about an empty package, so they appear with the first asset
const Figures = (props: ProposalProps) =>
	props.status.kind === "empty" ? null : (
		<>
			<DealSection title={P.capTitle}>
				<CapTable sides={props.sides} />
			</DealSection>
			<Impact {...props} />
		</>
	);

// The trade as it stands: what each team receives side by side, then both payrolls and both rosters in shared tables, then whether it can go out
export const Proposal = (props: ProposalProps) => (
	<Panel
		span={12}
		title={P.title}
		actions={
			<TextButton
				disabled={props.status.kind === "empty"}
				onClick={props.actions.clear}
			>
				{P.clear}
			</TextButton>
		}
	>
		<DealHalves>
			{props.sides.map((side) => (
				<SideColumn
					key={side.from}
					side={side}
					inspect={(pid) => props.inspect(side.from, pid)}
					references={props.references}
				/>
			))}
		</DealHalves>
		<Figures {...props} />
		<DealFooter {...props} />
	</Panel>
);
