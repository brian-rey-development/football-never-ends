import { useState, type ReactNode } from "react";
import type { TradePlayer, RosterSlot } from "@fne/football";
import {
	Table,
	Icon,
	Panel,
	Segmented,
	Select,
	StateMark,
	Tag,
	Tip,
	useColumnSort,
	type Column,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy, fill } from "../../copy.ts";
import { rosterNeeds } from "../FreeAgents/model.ts";
import type { Toggle, TradePick } from "./Assets.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

type Kind = "players" | "picks";

const ALL = "all";
const NEEDS = "needs";

export type RosterProps = {
	title: string;
	media: ReactNode;
	players: TradePlayer[];
	picks: TradePick[];
	slots: RosterSlot[];
	showNeeds: boolean;
	toggle: Toggle;
	inspect: (pid: number) => void;
};

const InDeal = ({
	label,
	checked,
	blocked,
	onToggle,
}: {
	label: string;
	checked: boolean;
	blocked: string | undefined;
	onToggle: () => void;
}) => {
	const box = (
		<label className="ds-check">
			<input
				type="checkbox"
				aria-label={label}
				checked={checked}
				disabled={blocked !== undefined}
				onChange={onToggle}
			/>
		</label>
	);
	return blocked ? <Tip tip={blocked}>{box}</Tip> : box;
};

const Marks = ({ p }: { p: TradePlayer }) => (
	<>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.market.marks.watching} />
		) : null}
		{p.excluded ? (
			<StateMark icon="lock" label={copy.trade.rosters.lockTip} />
		) : null}
		{p.injury ? (
			<Tag tone="alert">
				<Icon name="injury" />
				{fill(copy.market.marks.out, { games: p.injury.gamesRemaining })}
			</Tag>
		) : null}
	</>
);

const NameCell = ({
	p,
	inspect,
}: {
	p: TradePlayer;
	inspect: (pid: number) => void;
}) => (
	<span className="tc-name">
		<button
			type="button"
			className="tc-name-btn"
			onClick={() => inspect(p.pid)}
		>
			{p.name}
		</button>
		<Marks p={p} />
	</span>
);

const dealColumn = (toggle: Toggle): Column<TradePlayer> => ({
	key: "deal",
	label: <VisuallyHidden>{copy.trade.assets.inDeal}</VisuallyHidden>,
	cell: (p) => (
		<InDeal
			label={fill(copy.trade.assets.addPlayer, { name: p.name })}
			checked={p.included}
			blocked={p.untradable}
			onToggle={() => toggle("pids", p.pid)}
		/>
	),
});

const contractColumn = (): Column<TradePlayer> => ({
	key: "amount",
	...copy.terms.contract,
	tip: copy.trade.assets.contract.tip,
	cell: (p) => (
		<>
			{money(p.amount)}
			<Text tone="sub">
				{fill(copy.trade.assets.contract.through, { exp: p.exp })}
			</Text>
		</>
	),
	sortValue: (p) => p.amount,
});

const playerColumns = (
	props: RosterProps,
	references: Record<string, number | undefined>,
): Column<TradePlayer>[] => [
	dealColumn(props.toggle),
	{
		key: "player",
		...copy.terms.player,
		align: "left",
		cell: (p) => (
			<>
				<NameCell p={p} inspect={props.inspect} />
				<Text tone="sub">{p.pos}</Text>
			</>
		),
		ascendingFirst: true,
		sortValue: (p) => p.name,
	},
	{
		key: "age",
		...copy.terms.age,
		cell: (p) => p.age,
		ascendingFirst: true,
		sortValue: (p) => p.age,
	},
	{
		key: "ovr",
		...copy.terms.currentRole,
		align: "left",
		cell: (p) => <RoleCell range={p.ovr} starterOvr={references[p.pos]} />,
		sortValue: (p) => p.ovr.est,
	},
	contractColumn(),
];

const referencesOf = (slots: RosterSlot[]) =>
	Object.fromEntries(slots.map((slot) => [slot.pos, slot.starterOvr]));

const matches = (p: TradePlayer, pos: string, needs: string[]) =>
	pos === ALL || (pos === NEEDS ? needs.includes(p.pos) : p.pos === pos);

const PlayersTable = ({ props, pos }: { props: RosterProps; pos: string }) => {
	const columns = playerColumns(props, referencesOf(props.slots));
	const needs = rosterNeeds(props.slots);
	const { sort, rows } = useColumnSort(
		props.players.filter((p) => matches(p, pos, needs)),
		columns,
		{ key: "ovr", dir: "desc" },
	);
	return (
		<Table
			scroll
			columns={columns}
			rows={rows}
			rowKey={(p) => p.pid}
			isSubject={(p) => p.included}
			sort={sort}
			empty={
				pos === ALL
					? EMPTY.players
					: EMPTY.filtered(copy.terms.players.label.toLowerCase())
			}
		/>
	);
};

const LockButton = ({ pick, toggle }: { pick: TradePick; toggle: Toggle }) => (
	<button
		type="button"
		className="tc-icon-btn"
		aria-pressed={pick.excluded}
		title={
			pick.excluded
				? copy.trade.assets.allowInCounters
				: copy.trade.assets.keepOutOfCounters
		}
		onClick={() => toggle("dpidsExcluded", pick.dpid)}
	>
		<Icon
			name="lock"
			label={
				pick.excluded
					? copy.trade.assets.allowInCounters
					: copy.trade.assets.keepOutOfCounters
			}
		/>
	</button>
);

const pickColumns = (toggle: Toggle): Column<TradePick>[] => [
	{
		key: "deal",
		label: <VisuallyHidden>{copy.trade.assets.inDeal}</VisuallyHidden>,
		cell: (dp) => (
			<InDeal
				label={copy.trade.assets.addPick}
				checked={dp.included}
				blocked={undefined}
				onToggle={() => toggle("dpids", dp.dpid)}
			/>
		),
	},
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		fill: true,
		cell: (dp) => <SafeHtml dirty={dp.desc} />,
	},
	{
		key: "lock",
		label: <VisuallyHidden>{copy.trade.assets.excludeTip}</VisuallyHidden>,
		cell: (dp) => <LockButton pick={dp} toggle={toggle} />,
	},
];

const PicksTable = ({ props }: { props: RosterProps }) => (
	<Table
		dense
		scroll
		columns={pickColumns(props.toggle)}
		rows={props.picks}
		rowKey={(dp) => dp.dpid}
		isSubject={(dp) => dp.included}
		empty={copy.trade.assets.emptyPicks}
	/>
);

const positionsOf = (players: TradePlayer[], slots: RosterSlot[]) => {
	const present = new Set(players.map((p) => p.pos));
	return slots.map((slot) => slot.pos).filter((pos) => present.has(pos));
};

const PositionFilter = ({
	props,
	value,
	onChange,
}: {
	props: RosterProps;
	value: string;
	onChange: (pos: string) => void;
}) => {
	const needs = rosterNeeds(props.slots);
	return (
		<Select
			aria-label={copy.market.positionFilter.label}
			value={value}
			onChange={(e) => onChange(e.target.value)}
		>
			<option value={ALL}>{copy.market.positionFilter.all}</option>
			{props.showNeeds && needs.length > 0 ? (
				<option value={NEEDS}>
					{fill(copy.trade.rosters.needs, { list: needs.join(", ") })}
				</option>
			) : null}
			{positionsOf(props.players, props.slots).map((pos) => (
				<option key={pos} value={pos}>
					{pos}
				</option>
			))}
		</Select>
	);
};

const KindTabs = ({
	props,
	kind,
	onChange,
}: {
	props: RosterProps;
	kind: Kind;
	onChange: (kind: Kind) => void;
}) => (
	<Segmented
		label={copy.trade.assets.label}
		items={[
			{
				id: "players" as const,
				label: copy.terms.players.label,
			},
			{
				id: "picks" as const,
				label: copy.trade.rosters.picks,
			},
		]}
		value={kind}
		onChange={onChange}
	/>
);

const Controls = ({
	props,
	kind,
	setKind,
	pos,
	setPos,
}: {
	props: RosterProps;
	kind: Kind;
	setKind: (kind: Kind) => void;
	pos: string;
	setPos: (pos: string) => void;
}) => (
	<>
		{kind === "players" ? (
			<PositionFilter props={props} value={pos} onChange={setPos} />
		) : null}
		<KindTabs props={props} kind={kind} onChange={setKind} />
	</>
);

// One team's tradable assets as a compact list built for dealing: who, what role, what the contract costs and for how long. Everything else opens in the sheet
export const RosterPanel = (props: RosterProps) => {
	const [kind, setKind] = useState<Kind>("players");
	const [pos, setPos] = useState(ALL);
	return (
		<Panel
			span={6}
			flush
			media={props.media}
			title={props.title}
			actions={
				<Controls
					props={props}
					kind={kind}
					setKind={setKind}
					pos={pos}
					setPos={setPos}
				/>
			}
		>
			{kind === "players" ? (
				<PlayersTable props={props} pos={pos} />
			) : (
				<PicksTable props={props} />
			)}
		</Panel>
	);
};
