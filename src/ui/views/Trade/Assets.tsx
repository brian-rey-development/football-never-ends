import { useState } from "react";
import type { TradePlayer } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Table,
	Menu,
	Panel,
	Segmented,
	Tip,
	type Column,
	type MenuItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { useLocal } from "../../util/local.ts";
import { compareItem } from "../FreeAgents/actions.ts";
import {
	ageColumn,
	identityColumn,
	productionColumn,
	scoutedColumns,
} from "../FreeAgents/columns.tsx";
import {
	useMarketTable,
	type RankedColumn,
} from "../FreeAgents/MarketTable.tsx";
import type { AssetKey } from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

export type TradePick = Pick<
	View<"trade">["userPicks"][number],
	"dpid" | "desc" | "included" | "excluded"
>;

export type Toggle = (key: AssetKey, id: number) => void;

type Kind = "players" | "picks";

type InDealProps = {
	label: string;
	checked: boolean;
	blocked: string | undefined;
	onToggle: () => void;
};

const InDeal = ({ label, checked, blocked, onToggle }: InDealProps) => {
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

const excludeItem = (excluded: boolean, onSelect: () => void): MenuItem => ({
	id: "exclude",
	label: excluded
		? copy.trade.assets.allowInCounters
		: copy.trade.assets.keepOutOfCounters,
	icon: excluded ? "check" : "close",
	title: copy.trade.assets.excludeTip,
	onSelect,
});

type Options = { toggle: Toggle; excludable: boolean };

const playerItems = (
	p: TradePlayer,
	{ toggle, excludable }: Options,
	season: number,
): MenuItem[] => [
	...(excludable
		? [excludeItem(p.excluded, () => toggle("pidsExcluded", p.pid))]
		: []),
	compareItem(p, season),
];

const playerColumns = (
	references: Record<string, number | undefined>,
	options: Options,
	season: number,
): RankedColumn<TradePlayer>[] => [
	{
		key: "deal",
		label: <VisuallyHidden>{copy.trade.assets.inDeal}</VisuallyHidden>,
		cell: (p) => (
			<InDeal
				label={fill(copy.trade.assets.addPlayer, { name: p.name })}
				checked={p.included}
				blocked={p.untradable}
				onToggle={() => options.toggle("pids", p.pid)}
			/>
		),
	},
	identityColumn(),
	ageColumn(),
	...scoutedColumns<TradePlayer>(references),
	{
		key: "contract",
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
		sortable: true,
		sortValue: (p) => p.amount,
	},
	productionColumn<TradePlayer>(),
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
		cell: (p) => (
			<Menu
				label={fill(copy.market.actions.menuLabel, { name: p.name })}
				items={playerItems(p, options, season)}
			/>
		),
	},
];

const pickColumns = ({ toggle, excludable }: Options): Column<TradePick>[] => [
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
		cell: (dp) => <SafeHtml dirty={dp.desc} />,
	},
	...(excludable
		? [
				{
					key: "actions",
					label: (
						<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
					),
					cell: (dp: TradePick) => (
						<Menu
							label={copy.trade.assets.pickActions}
							items={[
								excludeItem(dp.excluded, () =>
									toggle("dpidsExcluded", dp.dpid),
								),
							]}
						/>
					),
				},
			]
		: []),
];

const PlayersTable = ({
	players,
	references,
	options,
}: {
	players: TradePlayer[];
	references: Record<string, number | undefined>;
	options: Options;
}) => {
	const { season } = useLocal(["season"]);
	const { table } = useMarketTable({
		players,
		columns: playerColumns(references, options, season),
		empty: EMPTY.players,
	});
	return table;
};

type AssetsProps = {
	title: string;
	players: TradePlayer[];
	picks: TradePick[];
	references: Record<string, number | undefined>;
	toggle: Toggle;
	excludable?: boolean;
};

const PicksTable = ({
	picks,
	options,
}: {
	picks: TradePick[];
	options: Options;
}) => (
	<Table
		dense
		columns={pickColumns(options)}
		rows={picks}
		rowKey={(dp) => dp.dpid}
		isSubject={(dp) => dp.included}
		empty={copy.trade.assets.emptyPicks}
	/>
);

const KindTabs = ({
	props,
	kind,
	onChange,
}: {
	props: AssetsProps;
	kind: Kind;
	onChange: (kind: Kind) => void;
}) => (
	<Segmented
		label={copy.trade.assets.label}
		items={[
			{
				id: "players" as const,
				label: fill(copy.trade.assets.playersTab, {
					count: props.players.length,
				}),
			},
			{
				id: "picks" as const,
				label: fill(copy.trade.assets.picksTab, { count: props.picks.length }),
			},
		]}
		value={kind}
		onChange={onChange}
	/>
);

const KindBody = ({ props, kind }: { props: AssetsProps; kind: Kind }) => {
	const options = {
		toggle: props.toggle,
		excludable: props.excludable ?? true,
	};
	return kind === "players" ? (
		<PlayersTable
			players={props.players}
			references={props.references}
			options={options}
		/>
	) : (
		<PicksTable picks={props.picks} options={options} />
	);
};

// One team's side of the market: its roster and picks, each one a checkbox away from the deal
export const Assets = (props: AssetsProps) => {
	const [kind, setKind] = useState<Kind>("players");
	return (
		<Panel
			title={props.title}
			flush
			actions={<KindTabs props={props} kind={kind} onChange={setKind} />}
		>
			<KindBody props={props} kind={kind} />
		</Panel>
	);
};
