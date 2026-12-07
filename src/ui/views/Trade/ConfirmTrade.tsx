import type { ReactNode } from "react";
import type { TradePlayer } from "@fne/football";
import {
	Button,
	Dialog,
	DealHalf,
	DealHalves,
	DealHead,
	DealSection,
	Table,
	TeamMark,
	Text,
	type Column,
} from "@fne/ui";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy, fill } from "../../copy.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import { money } from "../../components/domain/money.ts";
import { rosterOver, type DealSide } from "./deal.ts";
import { ImpactTable, impactRows } from "./DealImpact.tsx";
import { DealLedger } from "./Ledger.tsx";
import { sideText } from "./model.ts";

const C = copy.trade.confirm;

type Line = {
	key: string;
	asset: ReactNode;
	pos?: string;
	role?: ReactNode;
	salary?: string;
};

type References = Record<string, number | undefined>;

const playerLine = (p: TradePlayer, references: References): Line => ({
	key: `p${p.pid}`,
	asset: p.name,
	pos: p.pos,
	role: <RoleCell range={p.ovr} starterOvr={references[p.pos]} />,
	salary: money(p.amount),
});

const pickLine = (dp: DealSide["picks"][number]): Line => ({
	key: `d${dp.dpid}`,
	asset: <SafeHtml dirty={dp.desc} />,
});

const COLUMNS: Column<Line>[] = [
	{ key: "pos", ...copy.terms.pos, align: "left", cell: (l) => l.pos },
	{
		key: "asset",
		...copy.terms.player,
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
];

const Side = ({
	side,
	references,
}: {
	side: DealSide;
	references: References;
}) => (
	<DealHalf
		head={
			<DealHead
				media={<TeamMark team={side.mark} size="md" />}
				title={fill(copy.trade.proposal.receives, { name: side.shortName })}
				sub={sideText(side.players.length, side.picks.length)}
			/>
		}
	>
		<Table
			dense
			columns={COLUMNS}
			rows={[
				...side.players.map((p) => playerLine(p, references)),
				...side.picks.map(pickLine),
			]}
			rowKey={(line) => line.key}
		/>
	</DealHalf>
);

const RosterWarning = ({ side }: { side: DealSide }) => {
	const over = rosterOver(side.roster);
	return over > 0 ? (
		<Text tone="worse" as="p">
			{fill(C.rosterOver, {
				count: side.roster.after,
				max: side.roster.max,
				over,
			})}
		</Text>
	) : null;
};

type ConfirmProps = {
	open: boolean;
	onClose: () => void;
	onConfirm: () => void;
	sides: [DealSide, DealSide];
	references: References;
	forced: boolean;
};

// The last look before an offer goes out: what each team receives by name, the cap and roster it leaves, and what happens if the other team agrees
export const ConfirmTrade = (props: ConfirmProps) => {
	const rows = impactRows(props.sides);
	return (
		<Dialog
			open={props.open}
			onClose={props.onClose}
			size="xl"
			title={fill(C.title, { team: props.sides[1].name })}
			footer={
				<>
					<Button onClick={props.onClose}>{C.cancel}</Button>
					<Button
						variant="primary"
						ref={focusOnMount}
						onClick={props.onConfirm}
					>
						{copy.trade.deal.propose}
					</Button>
				</>
			}
		>
			<DealHalves>
				{props.sides.map((side) => (
					<Side key={side.from} side={side} references={props.references} />
				))}
			</DealHalves>
			<DealSection title={copy.trade.ledger.title}>
				<DealLedger compact sides={props.sides} />
			</DealSection>
			{rows.length > 0 ? (
				<DealSection title={copy.terms.rosterImpact.label}>
					<ImpactTable rows={rows} starterOvrs={props.references} />
				</DealSection>
			) : null}
			<RosterWarning side={props.sides[0]} />
			<Text tone="sub" as="p">
				{props.forced
					? C.forced
					: fill(C.consequence, { team: props.sides[1].name })}
			</Text>
		</Dialog>
	);
};
