import type { ReactNode } from "react";
import type { TradePlayer, RosterSlot } from "@fne/football";
import {
	Table,
	Cluster,
	Icon,
	IconButton,
	Segmented,
	Select,
	StateMark,
	Tag,
	useColumnSort,
	useViewState,
	WorkspacePane,
	type Column,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { InDeal } from "./InDeal.tsx";
import { copy, fill } from "../../copy.ts";
import { rosterNeeds } from "../FreeAgents/model.ts";
import type { Toggle, TradePick } from "./Assets.tsx";
import type { Side } from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

type Kind = "players" | "picks";

const ALL = "all";
const NEEDS = "needs";

export type RosterProps = {
	side: Side;
	title: string;
	media: ReactNode;
	players: TradePlayer[];
	picks: TradePick[];
	slots: RosterSlot[];
	showNeeds: boolean;
	toggle: Toggle;
	open: number | undefined;
	inspect: (pid: number) => void;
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

const NameCell = ({ p }: { p: TradePlayer }) => (
	<Cluster gap="sm">
		{p.name}
		<Marks p={p} />
	</Cluster>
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
				<NameCell p={p} />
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

const dealLabel = (players: TradePlayer[]) =>
	fill(copy.trade.rosters.inDeal, { count: players.length });

// What changes hands stays at the top of the list whatever the filter hides, so the deal is always in view in the pane that sends it
const pinned = (rows: TradePlayer[], all: TradePlayer[]) => {
	const sent = all.filter((p) => p.included);
	return sent.length === 0
		? { rows, groupOf: undefined }
		: {
				rows: [...sent, ...rows.filter((p) => !p.included)],
				groupOf: (p: TradePlayer) =>
					p.included
						? { key: "in", label: dealLabel(sent) }
						: { key: "rest", label: copy.trade.rosters.rest },
			};
};

const PlayersTable = ({ props, pos }: { props: RosterProps; pos: string }) => {
	const columns = playerColumns(props, referencesOf(props.slots));
	const needs = rosterNeeds(props.slots);
	const { sort, rows } = useColumnSort(
		props.players.filter((p) => matches(p, pos, needs)),
		columns,
		{ key: "ovr", dir: "desc" },
		`${props.side}:sort`,
	);
	const shown = pinned(rows, props.players);
	return (
		<Table
			columns={columns}
			rows={shown.rows}
			rowKey={(p) => p.pid}
			groupOf={shown.groupOf}
			sort={sort}
			inspect={{
				isOpen: (p) => p.pid === props.open,
				onInspect: (p) => props.inspect(p.pid),
				name: (p) => p.name,
			}}
			empty={
				pos === ALL
					? EMPTY.players
					: EMPTY.filtered(copy.terms.players.label.toLowerCase())
			}
		/>
	);
};

const LockButton = ({ pick, toggle }: { pick: TradePick; toggle: Toggle }) => (
	<IconButton
		icon="lock"
		variant="quiet"
		pressed={pick.excluded}
		label={
			pick.excluded
				? copy.trade.assets.allowInCounters
				: copy.trade.assets.keepOutOfCounters
		}
		onClick={() => toggle("dpidsExcluded", pick.dpid)}
	/>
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
		columns={pickColumns(props.toggle)}
		rows={[
			...props.picks.filter((dp) => dp.included),
			...props.picks.filter((dp) => !dp.included),
		]}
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
	kind,
	onChange,
}: {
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

// One team's tradable assets as a compact list built for dealing: who, what role, what the contract costs and for how long. What it sends sits first, and everything else opens in the sheet
export const RosterPane = (props: RosterProps) => {
	const [kind, setKind] = useViewState<Kind>(`${props.side}:kind`, "players");
	const [pos, setPos] = useViewState(`${props.side}:pos`, ALL);
	return (
		<WorkspacePane
			media={props.media}
			title={props.title}
			actions={
				<Cluster gap="sm">
					{kind === "players" ? (
						<PositionFilter props={props} value={pos} onChange={setPos} />
					) : null}
					<KindTabs kind={kind} onChange={setKind} />
				</Cluster>
			}
		>
			{kind === "players" ? (
				<PlayersTable props={props} pos={pos} />
			) : (
				<PicksTable props={props} />
			)}
		</WorkspacePane>
	);
};
