import { copy, fill } from "../../copy.ts";
import { useState } from "react";
import type { WatchedCollege, WatchedPlayer, WatchStatus } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	Cluster,
	EntityHeader,
	Menu,
	Page,
	Panel,
	Segmented,
	Select,
	StatGrid,
	Tip,
	type MenuItem,
	type StatItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { compareItem } from "../FreeAgents/actions.ts";
import {
	ageColumn,
	identityColumn,
	scoutedColumns,
} from "../FreeAgents/columns.tsx";
import {
	useMarketTable,
	type RankedColumn,
} from "../FreeAgents/MarketTable.tsx";
import { collegeNotice } from "./model.ts";
import { money } from "../../components/domain/money.ts";

type Props = View<"watchList">;

type WatchColumn = RankedColumn<WatchedPlayer>;

type Scope = "all" | WatchStatus;

const SCOPE_LABEL: Record<Scope, string> = copy.watchList.scopes;

const SCOPE_ORDER = [
	"all",
	"team",
	"freeAgent",
	"prospect",
	"college",
	"retired",
] as const;

const tooYoung = (p: WatchedPlayer) => p.college?.eligible === false;

const CollegeCell = ({ college }: { college: WatchedCollege }) => (
	<>
		<a href={helpers.leagueUrl(["college_program", college.abbrev])}>
			{college.abbrev}
		</a>
		<Text tone="sub">
			{fill(copy.watchList.collegeClass, { classLabel: college.classLabel })}
		</Text>
	</>
);

const ALL_LISTS = "all";
const NO_GAMES = "–";

const StatusCell = ({ p }: { p: WatchedPlayer }) => {
	if (p.status === "team") {
		return <TeamCell tid={p.tid} name="abbrev" />;
	}
	if (p.college) {
		return <CollegeCell college={p.college} />;
	}
	return p.status === "prospect" ? (
		<>{fill(copy.watchList.draftYear, { year: p.draftYear })}</>
	) : (
		<>{copy.watchList.statusSingular[p.status]}</>
	);
};

const ContractCell = ({ p }: { p: WatchedPlayer }) =>
	p.amount === undefined ? null : (
		<>
			{money(p.amount)}
			<Text tone="sub">
				{p.status === "freeAgent"
					? copy.watchList.asking
					: fill(copy.players.shared.through, { exp: p.exp ?? "" })}
			</Text>
		</>
	);

const BASE_COLUMNS: WatchColumn[] = [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (p) => <StatusCell p={p} />,
		sortable: true,
		sortValue: (p) => (p.status === "team" ? p.tid : -1),
	},
	{
		key: "gp",
		label: copy.terms.gamesPlayed.label,
		tip: copy.watchList.columns.gpTip,
		cell: (p) => (p.lastSeason === undefined ? NO_GAMES : p.gp),
		sortable: true,
		sortValue: (p) => p.gp,
	},
	{
		key: "av",
		label: copy.terms.av.label,
		tip: copy.watchList.columns.avTip,
		cell: (p) => (p.lastSeason === undefined ? NO_GAMES : p.av),
		sortable: true,
		sortValue: (p) => p.av,
	},
	{
		key: "contract",
		label: copy.terms.contract.label,
		tip: copy.watchList.columns.contractTip,
		cell: (p) => <ContractCell p={p} />,
		sortable: true,
		sortValue: (p) => p.amount,
	},
];

const NOTE_COLUMN: WatchColumn = {
	key: "note",
	label: copy.watchList.columns.note,
	align: "left",
	cell: (p) => <Text tone="muted">{p.note ?? ""}</Text>,
};

const LIST_COLUMN: WatchColumn = {
	key: "list",
	label: copy.watchList.columns.list,
	cell: (p) => p.list,
	sortable: true,
	sortValue: (p) => p.list,
};

// A player still in college has no pro seasons to compare
const rowActions = (p: WatchedPlayer, season: number): MenuItem[] => [
	{
		id: "unwatch",
		label: copy.players.shared.removeFromWatchlist,
		icon: "starFilled",
		onSelect: () =>
			void toWorker("main", "updatePlayerWatch", { pid: p.pid, watch: 0 }),
	},
	...(p.college ? [] : [compareItem(p, season)]),
];

const NotEligible = () => (
	<Tip tip={copy.watchList.notEligibleTip}>
		<Text tone="muted">{copy.watchList.notEligible}</Text>
	</Tip>
);

// The ability and potential of a college player too young for the draft are not the user's to know yet
const hiddenWhenTooYoung = (col: WatchColumn): WatchColumn => ({
	...col,
	cell: (p) => {
		if (!tooYoung(p)) {
			return col.cell(p);
		}
		return col.key === "ovr" ? <NotEligible /> : null;
	},
	sortValue: (p) => (tooYoung(p) ? undefined : col.sortValue?.(p)),
});

// Potential, notes and list numbers are shown only when someone on the list has one
const useColumns = (players: WatchedPlayer[]): WatchColumn[] => {
	const { season } = useLocal(["season"]);
	const starterOvrs = Object.fromEntries(
		players.map((p) => [p.pos, p.starterOvr]),
	);
	const scouted =
		scoutedColumns<WatchedPlayer>(starterOvrs).map(hiddenWhenTooYoung);
	const known = players.some((p) => p.pot !== undefined);
	return [
		identityColumn(),
		ageColumn(),
		...(new Set(players.map((p) => p.list)).size > 1 ? [LIST_COLUMN] : []),
		...(known ? scouted : scouted.filter((col) => col.key !== "pot")),
		...BASE_COLUMNS,
		...(players.some((p) => p.note) ? [NOTE_COLUMN] : []),
		{
			key: "actions",
			label: <VisuallyHidden>{copy.players.shared.actions}</VisuallyHidden>,
			cell: (p) => (
				<Menu
					label={fill(copy.players.shared.actionsFor, { name: p.name })}
					items={rowActions(p, season)}
				/>
			),
		},
	];
};

const scopesOf = (players: WatchedPlayer[]) => {
	const present = new Set(players.map((p) => p.status));
	return SCOPE_ORDER.filter(
		(scope) => scope === "all" || present.has(scope),
	).map((scope) => ({ id: scope, label: SCOPE_LABEL[scope] }));
};

type ListSelectProps = {
	lists: number[];
	value: string;
	onChange: (list: string) => void;
};

const ListSelect = ({ lists, value, onChange }: ListSelectProps) => (
	<Select
		aria-label={copy.terms.watchlist.label}
		value={value}
		onChange={(e) => onChange(e.target.value)}
	>
		<option value={ALL_LISTS}>{copy.watchList.allLists}</option>
		{lists.map((list) => (
			<option key={list} value={String(list)}>
				{fill(copy.watchList.listN, { list })}
			</option>
		))}
	</Select>
);

const summaryItems = (players: WatchedPlayer[]): StatItem[] => {
	const count = (status: WatchStatus) =>
		String(players.filter((p) => p.status === status).length);
	return [
		{ label: copy.watchList.summary.watching, value: String(players.length) },
		{ label: copy.watchList.scopes.team, value: count("team") },
		{ label: copy.watchList.scopes.freeAgent, value: count("freeAgent") },
		{ label: copy.watchList.scopes.prospect, value: count("prospect") },
		...(players.some((p) => p.status === "college")
			? [{ label: copy.watchList.scopes.college, value: count("college") }]
			: []),
	];
};

const clearList = async (target: "all" | number) => {
	const undoKey = await toWorker("main", "clearWatchList", target);
	showUndoNotification({
		undoKey,
		title:
			target === "all"
				? copy.watchList.clearedAll
				: fill(copy.watchList.clearedList, { list: target }),
	});
};

const ClearButton = ({ list }: { list: string }) => {
	const { busy, run } = useAction();
	const target = list === ALL_LISTS ? "all" : Number(list);
	return (
		<Button
			variant="quiet"
			disabled={busy}
			onClick={() => run(() => clearList(target))}
		>
			{target === "all"
				? copy.watchList.clearAll
				: fill(copy.watchList.clearList, { list: target })}
		</Button>
	);
};

const HeaderActions = ({ list, empty }: { list: string; empty: boolean }) => (
	<Cluster gap="sm">
		<ButtonLink href={helpers.leagueUrl(["player_stats", "watch"])}>
			{copy.watchList.stats}
		</ButtonLink>
		<ButtonLink href={helpers.leagueUrl(["player_ratings", "watch"])}>
			{copy.watchList.ratings}
		</ButtonLink>
		{empty ? null : <ClearButton list={list} />}
	</Cluster>
);

const useWatchView = (props: Props) => {
	const [scope, setScope] = useState<Scope>("all");
	const [list, setList] = useState(ALL_LISTS);
	const inList = props.footballWatch.filter(
		(p) => list === ALL_LISTS || String(p.list) === list,
	);
	const scopes = scopesOf(inList);
	// A scope can empty out after an unwatch or a list switch, so the table falls back to every player
	const active = scopes.some((item) => item.id === scope) ? scope : "all";
	return { list, setList, setScope, inList, scopes, active };
};

type WatchView = ReturnType<typeof useWatchView>;

const WatchFilters = ({ props, view }: { props: Props; view: WatchView }) => {
	const lists = [...new Set(props.footballWatch.map((p) => p.list))].toSorted(
		(a, b) => a - b,
	);
	return (
		<Cluster gap="sm">
			<Segmented
				label={copy.watchList.whereTheyAre}
				items={view.scopes}
				value={view.active}
				onChange={view.setScope}
			/>
			{lists.length > 1 ? (
				<ListSelect lists={lists} value={view.list} onChange={view.setList} />
			) : null}
		</Cluster>
	);
};

const WatchPanel = ({ props, view }: { props: Props; view: WatchView }) => {
	const { inList, active } = view;
	const { table } = useMarketTable({
		players: inList.filter((p) => active === "all" || p.status === active),
		columns: useColumns(inList),
		empty: copy.watchList.empty,
		resetKey: `${view.list}-${active}`,
	});
	return (
		<Panel
			title={copy.terms.players.label}
			flush
			actions={<WatchFilters props={props} view={view} />}
		>
			{table}
		</Panel>
	);
};

const CollegeNotice = ({ text, view }: { text: string; view: WatchView }) => (
	<>
		{text}{" "}
		<Button
			variant="quiet"
			onClick={() => {
				view.setList(ALL_LISTS);
				view.setScope("college");
			}}
		>
			{copy.watchList.showCollege}
		</Button>
	</>
);

// Everyone the user flagged, wherever they are now: on a roster, on the market, in a draft class, in college or retired
const WatchList = (props: Props) => {
	useTitleBar({ title: copy.terms.watchlist.label, hideBar: true });
	const view = useWatchView(props);
	const actions = (
		<HeaderActions list={view.list} empty={view.inList.length === 0} />
	);
	const notice = collegeNotice(props.footballWatch);
	return (
		<Page>
			<EntityHeader
				title={copy.terms.watchlist.label}
				details={
					notice
						? [<CollegeNotice key="college" text={notice} view={view} />]
						: undefined
				}
				actions={actions}
				summary={<StatGrid items={summaryItems(view.inList)} size="sm" />}
			/>
			<WatchPanel props={props} view={view} />
		</Page>
	);
};

export default WatchList;
