import type { DraftProspect } from "@fne/football";
import { PlayerCell } from "../../components/Cells.tsx";
import {
	Button,
	Icon,
	Menu,
	Panel,
	StateMark,
	Tag,
	type MenuItem,
	VisuallyHidden,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { compareItem, watchItem } from "../FreeAgents/actions.ts";
import { ageColumn, scoutedColumns } from "../FreeAgents/columns.tsx";
import {
	PositionSelect,
	useMarketTable,
	type RankedColumn,
} from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";

type ProspectColumn = RankedColumn<DraftProspect>;

export type PickContext = {
	onClock: boolean;
	busy: boolean;
	pick: (pid: number, simAfter: boolean) => void;
};

const rankColumn: ProspectColumn = {
	key: "rank",
	ascendingFirst: true,
	...copy.terms.scoutRank,
	cell: (p) => p.rank,
	sortable: true,
	sortValue: (p) => p.rank,
};

const TOP_OF_BOARD = 1;

const boardColumn = (boardRanks: Record<number, number>): ProspectColumn => ({
	key: "board",
	...copy.draft.prospects.board,
	cell: (p) => boardRanks[p.pid] ?? "",
	sortable: true,
	// A new column sorts high to low first, so the rank is negated to start with the top of the board
	sortValue: (p) => {
		const rank = boardRanks[p.pid];
		return rank === undefined ? undefined : -rank;
	},
});

const prospectMarks = (p: DraftProspect, onTop: boolean) => (
	<>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.market.marks.watching} />
		) : null}
		{onTop ? (
			<>
				{" "}
				<Tag>{copy.draft.prospects.topOfBoard}</Tag>
			</>
		) : null}
		{p.injury ? (
			<>
				{" "}
				<Tag tone="alert">
					<Icon name="injury" />
					{fill(copy.market.marks.out, { games: p.injury.gamesRemaining })}
				</Tag>
			</>
		) : null}
	</>
);

const identityColumn = (
	boardRanks: Record<number, number>,
): ProspectColumn => ({
	key: "player",
	ascendingFirst: true,
	...copy.terms.player,
	align: "left",
	cell: (p) => (
		<PlayerCell
			pid={p.pid}
			name={p.name}
			marks={prospectMarks(p, boardRanks[p.pid] === TOP_OF_BOARD)}
			sub={[p.pos]}
		/>
	),
	sortable: true,
	sortValue: (p) => p.name,
});

const draftColumn = (ctx: PickContext): ProspectColumn => ({
	key: "draft",
	label: <VisuallyHidden>{copy.draft.prospects.draft}</VisuallyHidden>,
	cell: (p) => (
		<Button disabled={ctx.busy} onClick={() => ctx.pick(p.pid, false)}>
			{copy.draft.prospects.draft}
		</Button>
	),
});

const prospectActions = (
	p: DraftProspect,
	ctx: PickContext,
	season: number,
): MenuItem[] => [
	{
		id: "draft-sim",
		label: copy.draft.prospects.draftThenSim,
		icon: "arrowRight",
		disabled: !ctx.onClock || ctx.busy,
		title: ctx.onClock ? undefined : copy.draft.prospects.notYourTurn,
		onSelect: () => ctx.pick(p.pid, true),
	},
	watchItem(p),
	compareItem(p, season),
];

// Potential stays hidden until a scout reports on a prospect, so an all-unknown column is left out
const withoutUnknownPotential = (
	columns: ProspectColumn[],
	prospects: DraftProspect[],
) =>
	prospects.some((p) => p.pot !== undefined)
		? columns
		: columns.filter((col) => col.key !== "pot");

const pickingColumns = (ctx: PickContext, season: number): ProspectColumn[] => [
	...(ctx.onClock ? [draftColumn(ctx)] : []),
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
		cell: (p) => (
			<Menu
				label={fill(copy.market.actions.menuLabel, { name: p.name })}
				items={prospectActions(p, ctx, season)}
			/>
		),
	},
];

const useColumns = (
	prospects: DraftProspect[],
	references: Record<string, number | undefined>,
	boardRanks: Record<number, number>,
	ctx: PickContext,
): ProspectColumn[] => {
	const { season, spectator } = useLocal(["season", "spectator"]);
	return [
		rankColumn,
		boardColumn(boardRanks),
		identityColumn(boardRanks),
		ageColumn(),
		...withoutUnknownPotential(
			scoutedColumns<DraftProspect>(references),
			prospects,
		),
		...(spectator ? [] : pickingColumns(ctx, season)),
	];
};

export const Prospects = ({
	prospects,
	positions,
	references,
	boardRanks,
	pos,
	setPos,
	ctx,
}: {
	prospects: DraftProspect[];
	positions: string[];
	references: Record<string, number | undefined>;
	boardRanks: Record<number, number>;
	pos: string;
	setPos: (pos: string) => void;
	ctx: PickContext;
}) => {
	const { table } = useMarketTable({
		players: prospects.filter((p) => pos === ALL_POSITIONS || p.pos === pos),
		columns: useColumns(prospects, references, boardRanks, ctx),
		empty:
			pos === ALL_POSITIONS
				? copy.draft.prospects.emptyAll
				: copy.draft.prospects.emptyPosition,
		initialSort: "rank",
		resetKey: pos,
	});
	return (
		<Panel
			title={copy.terms.prospects.label}
			flush
			actions={
				<PositionSelect value={pos} onChange={setPos} positions={positions} />
			}
		>
			{table}
		</Panel>
	);
};
