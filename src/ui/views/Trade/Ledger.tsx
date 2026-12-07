import { MINUS_SIGN } from "@fne/kernel";
import {
	Cluster,
	Table,
	TeamLabel,
	Text,
	type Column,
	type TextTone,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import {
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";
import { rosterOver, type DealSide } from "./deal.ts";
import { sideText } from "./model.ts";
import { stepsText, type PositionChange } from "./impact.ts";
import { PayrollBar, payrollScale } from "./OfferImpact.tsx";

const L = copy.trade.ledger;

const signed = (amount: number) => {
	if (amount > 0) {
		return `+${moneyMillions(amount)}`;
	}
	return amount < 0
		? `${MINUS_SIGN}${moneyMillions(-amount)}`
		: moneyMillions(amount);
};

const spaceAfter = (side: DealSide) =>
	side.cap.cap === undefined ? 0 : side.cap.cap - side.cap.after;

const Toned = ({ tone, children }: { tone?: TextTone; children: string }) => (
	<Text tone={tone}>{children}</Text>
);

const RosterAfter = ({ side }: { side: DealSide }) => {
	const over = rosterOver(side.roster);
	return (
		<>
			<Toned tone={over > 0 ? "worse" : undefined}>
				{fill(L.rosterOf, { count: side.roster.after, max: side.roster.max })}
			</Toned>
			{over > 0 ? (
				<Text tone="worse">{fill(L.rosterOver, { count: over })}</Text>
			) : null}
		</>
	);
};

const CapSpace = ({ side }: { side: DealSide }) => {
	const space = spaceAfter(side);
	return (
		<Toned tone={space < 0 ? "worse" : undefined}>
			{space < 0
				? fill(L.overCap, { amount: moneyMillions(-space) })
				: moneyMillions(space)}
		</Toned>
	);
};

const SHOWN_MOVES = 3;

// The biggest moves of the best player at a position, as the position and the points of five it gains or loses
const Moves = ({ changes }: { changes: PositionChange[] }) => {
	const moved = changes.filter((c) => c.steps !== 0).slice(0, SHOWN_MOVES);
	return moved.length === 0 ? (
		<Text tone="muted">{copy.trade.impact.none}</Text>
	) : (
		<Cluster gap="sm" nowrap>
			{moved.map((c) => (
				<span key={c.pos}>
					{c.pos}{" "}
					<Text tone={c.steps > 0 ? "better" : "worse"}>
						{stepsText(c.steps)}
					</Text>
				</span>
			))}
		</Cluster>
	);
};

const columns = (
	capped: boolean,
	scale: ReturnType<typeof payrollScale>,
): Column<DealSide>[] => [
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		fill: true,
		cell: (side) => <TeamLabel team={side.mark} name={side.shortName} />,
	},
	{
		key: "receives",
		...L.receives,
		align: "left",
		cell: (side) => sideText(side.players.length, side.picks.length),
	},
	...(capped
		? [
				{
					key: "space",
					...L.capSpace,
					cell: (side: DealSide) => <CapSpace side={side} />,
				},
			]
		: []),
	{
		key: "roster",
		...L.roster,
		cell: (side) => <RosterAfter side={side} />,
	},
	{
		key: "payroll",
		...copy.trade.proposal.projectedPayroll,
		align: "left",
		cell: (side) => (
			<PayrollBar
				payroll={side.cap}
				scale={scale}
				label={fill(L.payrollOf, { team: side.shortName })}
			/>
		),
	},
	{
		key: "change",
		...copy.trade.proposal.payrollChange,
		cell: (side) => signed(side.cap.after - side.cap.before),
	},
	{
		key: "impact",
		...copy.terms.rosterImpact,
		align: "left",
		cell: (side) => <Moves changes={side.changes} />,
	},
];

// The review lists what changes hands and the depth chart moves in full, so its ledger keeps only the cap and the roster
const COMPACT_OUT = new Set(["receives", "impact"]);

// Both teams' payroll, cap space, roster size and depth chart as the deal would leave them, one row each, so the consequences stay in one place whatever the deal holds
export const DealLedger = ({
	sides,
	compact,
}: {
	sides: [DealSide, DealSide];
	compact?: boolean;
}) => {
	const capped = sides[0].cap.cap !== undefined;
	const scale = payrollScale(
		sides.map((side) => side.cap),
		sides[0].cap.cap === undefined
			? undefined
			: sides[0].cap.cap * THOUSANDS_PER_MILLION,
	);
	return (
		<Table
			dense
			columns={columns(capped, scale).filter(
				(col) => !compact || !COMPACT_OUT.has(col.key),
			)}
			rows={sides}
			rowKey={(side) => side.mark.abbrev || side.name}
		/>
	);
};
