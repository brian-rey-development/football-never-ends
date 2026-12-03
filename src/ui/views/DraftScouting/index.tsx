import { useState } from "react";
import type { DraftClass, ScoutedProspect } from "@fne/football";
import type { View } from "@fne/contract";
import {
	EmptyState,
	EntityHeader,
	Grid,
	GridColumn,
	Menu,
	Page,
	Panel,
	Segmented,
	StatGrid,
	TeamMark,
	VisuallyHidden,
} from "@fne/ui";
import { Histogram } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import { reportItem, watchItem } from "../FreeAgents/actions.ts";
import {
	ageColumn,
	identityColumn,
	scoutedColumns,
} from "../FreeAgents/columns.tsx";
import {
	PositionSelect,
	useMarketTable,
	type RankedColumn,
} from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";
import { Positions } from "../FreeAgents/Positions.tsx";
import { abilitySpread, summaryItems } from "./model.ts";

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

const useClassTable = ({ props, draftClass, state }: BoardProps) => {
	const { pos } = state;
	const references = Object.fromEntries(
		props.footballScouting.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	const { table } = useMarketTable({
		players: draftClass.prospects.filter(
			(p) => pos === ALL_POSITIONS || p.pos === pos,
		),
		columns: useColumns(
			draftClass.prospects,
			references,
			props.footballScouting.enabled,
		),
		empty:
			pos === ALL_POSITIONS
				? copy.draftScouting.empty.all
				: copy.draftScouting.empty.position,
		initialSort: "rank",
		resetKey: `${state.season}-${pos}`,
	});
	return table;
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

const MIN_SPREAD_PROSPECTS = 10;
const SPREAD_HEIGHT = 220;
const SPREAD = copy.draftScouting.spread;

const SpreadPanel = ({ draftClass }: { draftClass: DraftClass }) => {
	if (draftClass.prospects.length < MIN_SPREAD_PROSPECTS) {
		return null;
	}
	const { values, domain, bins, top } = abilitySpread(draftClass.prospects);
	return (
		<Panel title={SPREAD.title} meta={SPREAD.meta}>
			<Histogram
				values={values}
				domain={domain}
				bins={bins}
				subject={
					top === undefined ? undefined : { value: top, label: SPREAD.subject }
				}
				xTitle={SPREAD.xTitle}
				yTitle={SPREAD.yTitle}
				format={String}
				height={SPREAD_HEIGHT}
				label={fill(SPREAD.chartLabel, { season: draftClass.season })}
			/>
		</Panel>
	);
};

const ClassPanel = (panel: BoardProps) => {
	const { props, draftClass, state } = panel;
	const table = useClassTable(panel);
	const inCollege = draftClass.inCollege ? (
		<Panel
			title={fill(copy.draftScouting.classTitle, {
				season: draftClass.season,
			})}
		>
			<InCollege season={draftClass.season} />
		</Panel>
	) : null;
	if (inCollege && draftClass.prospects.length === 0) {
		return inCollege;
	}
	const filter = (
		<PositionSelect
			value={state.pos}
			onChange={state.setPos}
			positions={props.footballScouting.positions.map((slot) => slot.pos)}
		/>
	);
	const title = inCollege
		? copy.draftScouting.keptTitle
		: fill(copy.draftScouting.classTitle, { season: draftClass.season });
	return (
		<>
			{inCollege}
			<SpreadPanel draftClass={draftClass} />
			<Panel title={title} flush actions={filter}>
				{table}
			</Panel>
		</>
	);
};

const useBoardState = (classes: DraftClass[]): BoardState => {
	const [season, setSeason] = useState(classes[0]?.season ?? 0);
	const [pos, setPos] = useState(ALL_POSITIONS);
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

const REPORTS_OFF = [copy.draftScouting.reportsOff];

type HeaderProps = {
	props: Props;
	draftClass: DraftClass | undefined;
	state: BoardState;
};

const SwitchFor = ({ props, draftClass, state }: HeaderProps) => (
	<ClassSwitch
		classes={props.footballScouting.classes}
		value={draftClass?.season ?? state.season}
		onChange={state.setSeason}
	/>
);

const BoardHeader = ({ props, draftClass, state }: HeaderProps) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const items = draftClass
		? summaryItems(props.footballScouting, draftClass)
		: [];
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />}
			context={copy.draftScouting.context}
			title={copy.draftScouting.pageTitle}
			details={props.footballScouting.enabled ? undefined : REPORTS_OFF}
			actions={<SwitchFor {...{ props, draftClass, state }} />}
			summary={
				items.length > 0 ? <StatGrid items={items} size="sm" /> : undefined
			}
			tabs={<DraftTabs value="draft_scouting" />}
		/>
	);
};

const PositionRail = ({
	props,
	state,
}: {
	props: Props;
	state: BoardState;
}) => (
	<Positions
		slots={props.footballScouting.positions}
		active={state.pos}
		onSelect={(next) => state.setPos(next === state.pos ? ALL_POSITIONS : next)}
	/>
);

const ClassGrid = (board: BoardProps) => (
	<Grid>
		<GridColumn span={9}>
			<ClassPanel {...board} />
		</GridColumn>
		<GridColumn span={3} sticky>
			<PositionRail props={board.props} state={board.state} />
		</GridColumn>
	</Grid>
);

// Future draft classes ranked by the user's scouts, where a report is the way to see past the range to a prospect's potential
const DraftScouting = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.draftScouting.pageTitle, hideBar: true });
	const classes = props.footballScouting.classes;
	const state = useBoardState(classes);
	const draftClass =
		classes.find((c) => c.season === state.season) ?? classes[0];
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<BoardHeader props={props} draftClass={draftClass} state={state} />
			{draftClass ? (
				<ClassGrid props={props} draftClass={draftClass} state={state} />
			) : null}
		</Page>
	);
};

export default DraftScouting;
