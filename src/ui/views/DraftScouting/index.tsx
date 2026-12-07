import type { DraftClass, ScoutedProspect } from "@fne/football";
import type { View } from "@fne/contract";
import { rosterNeeds } from "@fne/football";
import {
	Cluster,
	EmptyState,
	ExplorerLayout,
	Menu,
	Panel,
	Segmented,
	Table,
	Text,
	TextButton,
	VisuallyHidden,
	usePages,
	useColumnSort,
	useViewState,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useRoomHeader } from "../Draft/roomHeader.tsx";
import { reportItem, watchItem } from "../FreeAgents/actions.ts";
import {
	ageColumn,
	identityColumn,
	scoutedColumns,
} from "../FreeAgents/columns.tsx";
import {
	PositionSelect,
	type RankedColumn,
} from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { summaryItems } from "./model.ts";

type Props = View<"draftScouting">;

type ProspectColumn = RankedColumn<ScoutedProspect>;

const reportText = (p: ScoutedProspect) => {
	if (p.scouting.pending) {
		return copy.draftScouting.columns.requested;
	}
	return p.scouting.reports > 0 ? countText(p.scouting.reports, "report") : "";
};

const REPORT_COLUMN: ProspectColumn = {
	key: "report",
	...copy.draftScouting.columns.reports,
	align: "left",
	cell: reportText,
	sortable: true,
	sortValue: (p) => p.scouting.reports + (p.scouting.pending ? 0.5 : 0),
};

const RANK_COLUMN: ProspectColumn = {
	key: "rank",
	ascendingFirst: true,
	...copy.terms.scoutRank,
	cell: (p) => p.rank,
	sortable: true,
	sortValue: (p) => p.rank,
};

const hasReports = (prospects: ScoutedProspect[]) =>
	prospects.some((p) => p.scouting.pending || p.scouting.reports > 0);

const ProspectActions = ({
	p,
	enabled,
}: {
	p: ScoutedProspect;
	enabled: boolean;
}) => (
	<Menu
		label={fill(copy.market.actions.menuLabel, { name: p.name })}
		items={[...(enabled ? [reportItem(p)] : []), watchItem(p)]}
	/>
);

// Potential and report status stay hidden until a scout has reported on someone in the class
const useColumns = (
	prospects: ScoutedProspect[],
	references: Record<string, number | undefined>,
	enabled: boolean,
): ProspectColumn[] => {
	const known = prospects.some((p) => p.pot !== undefined);
	const scouted = scoutedColumns<ScoutedProspect>(references);
	return [
		RANK_COLUMN,
		identityColumn(),
		ageColumn(),
		...(known ? scouted : scouted.filter((col) => col.key !== "pot")),
		...(hasReports(prospects) ? [REPORT_COLUMN] : []),
		{
			key: "actions",
			label: (
				<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
			),
			cell: (p) => <ProspectActions p={p} enabled={enabled} />,
		},
	];
};

type BoardState = {
	season: number;
	setSeason: (season: number) => void;
	pos: string;
	setPos: (pos: string) => void;
};

type BoardProps = { props: Props; draftClass: DraftClass; state: BoardState };

const PAGE_SIZE = 50;

const useClassTable = ({ props, draftClass, state }: BoardProps) => {
	const { pos } = state;
	const references = Object.fromEntries(
		props.footballScouting.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	const columns = useColumns(
		draftClass.prospects,
		references,
		props.footballScouting.enabled,
	);
	const rows = draftClass.prospects.filter(
		(p) => pos === ALL_POSITIONS || p.pos === pos,
	);
	const sorted = useColumnSort(
		rows,
		columns,
		{ key: "rank", dir: "asc" },
		"class",
	);
	const { shown, pager } = usePages(
		sorted.rows,
		PAGE_SIZE,
		`${state.season}-${pos}`,
		"class",
	);
	return (
		<>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(p) => p.pid}
				sort={sorted.sort}
				empty={
					pos === ALL_POSITIONS
						? copy.draftScouting.empty.all
						: copy.draftScouting.empty.position
				}
			/>
			{pager}
		</>
	);
};

const InCollege = ({ season }: { season: number }) => (
	<EmptyState>
		{fill(copy.draftScouting.inCollege.before, { season })}{" "}
		<a href={helpers.leagueUrl(["college_draft_class"])}>
			{copy.draftScouting.inCollege.link}
		</a>{" "}
		{copy.draftScouting.inCollege.after}
	</EmptyState>
);

const classTitle = (draftClass: DraftClass) =>
	draftClass.inCollege
		? copy.draftScouting.keptTitle
		: fill(copy.draftScouting.classTitle, { season: draftClass.season });

// A class still in college has no pool yet, so the panel says where its players can be followed, above any prospects kept from before the college league
const ClassPanel = (panel: BoardProps) => {
	const { draftClass } = panel;
	const table = useClassTable(panel);
	const empty = draftClass.inCollege && draftClass.prospects.length === 0;
	return (
		<Panel
			title={classTitle(draftClass)}
			sub={countText(
				draftClass.prospects.length,
				copy.draftBoard.pool.prospect,
			)}
			flush={!empty}
		>
			{draftClass.inCollege ? <InCollege season={draftClass.season} /> : null}
			{empty ? null : table}
		</Panel>
	);
};

const useBoardState = (classes: DraftClass[]): BoardState => {
	const [season, setSeason] = useViewState("season", classes[0]?.season ?? 0);
	const [pos, setPos] = useViewState("pos", ALL_POSITIONS);
	return { season, setSeason, pos, setPos };
};

const ClassSwitch = ({
	classes,
	value,
	onChange,
}: {
	classes: DraftClass[];
	value: number;
	onChange: (season: number) => void;
}) => (
	<Segmented
		label={copy.draftScouting.classLabel}
		items={classes.map((c) => ({
			id: String(c.season),
			label: String(c.season),
		}))}
		value={String(value)}
		onChange={(id) => onChange(Number(id))}
	/>
);

// The roster's thin spots as one-click position filters beside the position menu, so the class can be read against the depth chart without a second panel
const Needs = ({ props, state }: { props: Props; state: BoardState }) => {
	const needs = rosterNeeds(props.footballScouting.positions);
	return needs.length === 0 ? null : (
		<Cluster gap="sm">
			<Text tone="sub">{copy.terms.rosterNeeds.label}</Text>
			{needs.map((pos) => (
				<TextButton
					key={pos}
					aria-pressed={state.pos === pos}
					onClick={() => state.setPos(state.pos === pos ? ALL_POSITIONS : pos)}
				>
					{pos}
				</TextButton>
			))}
		</Cluster>
	);
};

const Filters = ({ props, state }: { props: Props; state: BoardState }) => (
	<Cluster gap="lg">
		<PositionSelect
			value={state.pos}
			onChange={state.setPos}
			positions={props.footballScouting.positions.map((slot) => slot.pos)}
		/>
		<Needs props={props} state={state} />
	</Cluster>
);

const factsOf = (props: Props, draftClass: DraftClass | undefined) => [
	...(draftClass ? summaryItems(props.footballScouting, draftClass) : []),
	...(props.footballScouting.enabled
		? []
		: [
				{
					label: copy.draftScouting.reportsLabel,
					value: copy.draftScouting.reportsOff,
				},
			]),
];

// Future draft classes ranked by the user's scouts, where a report is the way to see past the range to a prospect's potential
const DraftScouting = (props: Props) => {
	const classes = props.footballScouting.classes;
	const state = useBoardState(classes);
	const draftClass =
		classes.find((c) => c.season === state.season) ?? classes[0];
	const header = useRoomHeader({
		page: "draft_scouting",
		season: draftClass?.season,
		facts: factsOf(props, draftClass),
		actions: (
			<ClassSwitch
				classes={classes}
				value={draftClass?.season ?? state.season}
				onChange={state.setSeason}
			/>
		),
	});
	return (
		<ExplorerLayout
			header={header}
			filters={<Filters props={props} state={state} />}
		>
			{draftClass ? (
				<ClassPanel props={props} draftClass={draftClass} state={state} />
			) : (
				<EmptyState>{copy.draftScouting.empty.all}</EmptyState>
			)}
		</ExplorerLayout>
	);
};

export default DraftScouting;
