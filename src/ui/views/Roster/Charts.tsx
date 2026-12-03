import { pct, clamp } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import {
	type FootballRoster,
	type RosterPlayer,
	type RosterSlot,
	rangeLabel,
} from "@fne/football";
import {
	BarList,
	Key,
	KeyItem,
	Meter,
	Panel,
	type BarRow,
	type Span,
} from "@fne/ui";
import { Columns } from "@fne/ui";
import { RangeScatter } from "../../components/domain/RangeScatter.tsx";
import { averageAge, groupLabel, healthy } from "./model.ts";
import { money } from "../../components/domain/money.ts";

const CHART_HEIGHT = 240;
const PRIME = { from: 25, to: 29 } as const;
const AGE_SPAN = { from: 21, to: 35 } as const;

const AGES = Array.from(
	{ length: AGE_SPAN.to - AGE_SPAN.from + 1 },
	(_, i) => AGE_SPAN.from + i,
);

// The youngest and oldest columns collect everyone beyond them, so no player falls off the chart
const ageLabel = (age: number) =>
	age === AGE_SPAN.from
		? `≤${age}`
		: age === AGE_SPAN.to
			? `${age}+`
			: String(age);

const ageCounts = (players: RosterPlayer[]) => {
	const clamped = players.map((p) => clamp(p.age, AGE_SPAN.from, AGE_SPAN.to));
	return AGES.map((age) => ({
		age,
		count: clamped.filter((value) => value === age).length,
	}));
};

export const AgeProfile = ({
	players,
	span,
}: {
	players: RosterPlayer[];
	span: Span;
}) => (
	<Panel
		title={copy.roster.charts.ageProfile}
		meta={fill(copy.roster.charts.averageAge, {
			age: averageAge(players).toFixed(1),
		})}
		span={span}
		actions={
			<Key>
				<KeyItem kind="square" color="var(--accent)">
					{fill(copy.roster.charts.prime, { from: PRIME.from, to: PRIME.to })}
				</KeyItem>
				<KeyItem kind="square">{copy.roster.charts.otherAges}</KeyItem>
			</Key>
		}
	>
		<Columns
			columns={ageCounts(players).map(({ age, count }) => ({
				id: age,
				label: ageLabel(age),
				value: count,
				muted: age < PRIME.from || age > PRIME.to,
				tip: (
					<>
						<b>{fill(copy.roster.charts.ageTip, { label: ageLabel(age) })}</b>
						{countText(count, copy.players.shared.units.player)}
					</>
				),
			}))}
			yLabel={copy.terms.players.label}
			axisLabel={copy.terms.age.label}
			format={String}
			height={CHART_HEIGHT}
			label={copy.roster.charts.playersByAge}
		/>
	</Panel>
);

const ALLOCATION_KEY = (
	<Key>
		<KeyItem kind="band" color="var(--accent)">
			{copy.roster.charts.selectedPlayer}
		</KeyItem>
		<KeyItem kind="band" color="var(--mark-grey)">
			{copy.terms.abilityRange.label}
		</KeyItem>
	</Key>
);

const allocationPoint = (p: RosterPlayer, selected: number | undefined) => ({
	id: p.pid,
	name: p.name,
	x: p.salary,
	lo: p.ovr.lo,
	hi: p.ovr.hi,
	subject: p.pid === selected,
	tip: (
		<>
			<b>{p.name}</b>
			{fill(copy.roster.charts.allocationTip, {
				pos: p.pos,
				salary: money(p.salary),
				range: rangeLabel(p.ovr),
			})}
		</>
	),
});

export const TalentAllocation = ({
	players,
	selected,
	onSelect,
	span,
}: {
	players: RosterPlayer[];
	selected: number | undefined;
	onSelect: (pid: number) => void;
	span: Span;
}) => (
	<Panel
		title={copy.roster.charts.talentAllocation}
		span={span}
		actions={ALLOCATION_KEY}
	>
		<RangeScatter
			points={players.map((p) => allocationPoint(p, selected))}
			xLabel={copy.terms.salary.label}
			yLabel={copy.terms.ability.label}
			formatX={money}
			onSelect={onSelect}
			height={CHART_HEIGHT}
			label={copy.roster.charts.abilityAgainstSalary}
		/>
	</Panel>
);

const spendingRow = (
	slot: RosterSlot,
	max: number,
	active: string | undefined,
): BarRow => ({
	key: slot.pos,
	label: groupLabel(slot.pos),
	bar: (
		<Meter
			value={slot.spending}
			domain={[0, max]}
			reference={slot.leagueSpending}
			tone={slot.pos === active ? "accent" : "grey"}
		/>
	),
	value: money(slot.spending),
	subject: slot.pos === active,
});

export const PositionalSpending = ({
	roster,
	active,
	span,
}: {
	roster: FootballRoster;
	active: string | undefined;
	span: Span;
}) => {
	const slots = roster.slots.toSorted((a, b) => b.spending - a.spending);
	const max = Math.max(
		1,
		...slots.flatMap((slot) => [slot.spending, slot.leagueSpending]),
	);
	const top = slots[0];
	return (
		<Panel
			title={copy.roster.charts.positionalSpending}
			meta={
				top
					? fill(copy.roster.charts.payrollShare, {
							group: groupLabel(top.pos),
							share: pct(top.spending / Math.max(1, roster.cap.payroll)),
						})
					: undefined
			}
			span={span}
			actions={
				<Key>
					<KeyItem kind="square">{copy.roster.charts.yourPayroll}</KeyItem>
					<KeyItem kind="tick">{copy.roster.charts.leagueAverage}</KeyItem>
				</Key>
			}
		>
			<BarList
				label={copy.roster.charts.payrollByPosition}
				head={copy.roster.charts.payrollHead}
				rows={slots.map((slot) => spendingRow(slot, max, active))}
			/>
		</Panel>
	);
};

const depthRow = (slot: RosterSlot, players: RosterPlayer[]): BarRow => {
	const available = players.filter(
		(p) => p.pos === slot.pos && healthy(p),
	).length;
	return {
		key: slot.pos,
		label: groupLabel(slot.pos),
		note:
			available < slot.target
				? fill(copy.roster.charts.short, { count: slot.target - available })
				: undefined,
		bar: (
			<Meter
				value={available}
				domain={[0, Math.max(slot.target, slot.count)]}
				reference={slot.target}
				tone={available < slot.target ? "worse" : "grey"}
			/>
		),
		value: `${available}/${slot.target}`,
	};
};

export const AvailableDepth = ({
	roster,
	span,
}: {
	roster: FootballRoster;
	span: Span;
}) => (
	<Panel
		title={copy.roster.charts.availableDepth}
		span={span}
		actions={
			<Key>
				<KeyItem kind="square">{copy.roster.charts.healthyPlayers}</KeyItem>
				<KeyItem kind="tick">{copy.roster.charts.depthTarget}</KeyItem>
			</Key>
		}
	>
		<BarList
			label={copy.roster.charts.healthyByPosition}
			head={copy.roster.charts.depthHead}
			rows={roster.slots.map((slot) => depthRow(slot, roster.players))}
		/>
	</Panel>
);
