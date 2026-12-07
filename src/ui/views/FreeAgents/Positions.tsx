import { type RosterSlot, rangeLabel } from "@fne/football";
import { Table, Panel, Text, type Column } from "@fne/ui";
import { Bullet } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { isNeed, missingStarters, starterGrade } from "./model.ts";

const SIDE_LABEL: Record<RosterSlot["side"], string> = copy.market.sides;

const starterCell = (slot: RosterSlot) =>
	missingStarters(slot) > 0
		? fill(copy.market.starterCell, {
				count: slot.count,
				starters: slot.starters,
			})
		: (starterGrade(slot) ?? "");

// One scale for every position, so a deep unit reads longer than a thin one
const barDomain = (slots: readonly RosterSlot[]) =>
	[0, Math.max(...slots.map((s) => Math.max(s.count, s.target))) + 1] as const;

const columnsOf = (
	slots: readonly RosterSlot[],
	compact: boolean,
): Column<RosterSlot>[] => {
	const domain = barDomain(slots);
	return [
		{ key: "pos", ...copy.terms.pos, align: "left", cell: (slot) => slot.pos },
		{
			key: "bar",
			label: copy.market.positionBar.label,
			tip: copy.market.positionBar.tip,
			align: "left",
			cell: (slot) => (
				<Bullet
					value={slot.count}
					domain={domain}
					bands={[slot.starters]}
					target={slot.target}
					targetLabel={copy.market.positionBar.target}
					tone={slot.count < slot.target ? "worse" : "accent"}
					label={fill(copy.market.positionBar.aria, { pos: slot.pos })}
				/>
			),
		},
		{ key: "count", ...copy.terms.players, cell: (slot) => slot.count },
		{
			key: "starters",
			...copy.terms.starters,
			cell: (slot) => (
				<Text tone={isNeed(slot) ? "loss" : undefined}>
					{starterCell(slot)}
				</Text>
			),
		},
		...(compact
			? []
			: [
					{
						key: "starter",
						...copy.terms.leagueAvg,
						cell: (slot: RosterSlot) =>
							slot.starterOvr === undefined
								? ""
								: rangeLabel({ lo: slot.starterOvr, hi: slot.starterOvr }),
					},
				]),
	];
};

// The user's roster by position, so a thin spot points straight at the free agents who fill it
export const Positions = ({
	slots,
	active,
	onSelect,
	compact = false,
}: {
	slots: RosterSlot[];
	active: string;
	onSelect: (pos: string) => void;
	// Drops the league average column, for a narrow column beside a wide panel
	compact?: boolean;
}) => (
	<Panel title={copy.freeAgents.panels.roster} flush>
		<Table
			dense
			columns={columnsOf(slots, compact)}
			rows={slots}
			rowKey={(slot) => slot.pos}
			groupOf={(slot) => ({ key: slot.side, label: SIDE_LABEL[slot.side] })}
			selection={{
				isSelected: (slot) => slot.pos === active,
				onSelect: (slot) => onSelect(slot.pos),
			}}
		/>
	</Panel>
);
