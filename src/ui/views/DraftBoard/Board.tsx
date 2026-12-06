import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	Button,
	Icon,
	PanelFoot,
	Panel,
	RoomHead,
	TableShell,
	usePages,
	VisuallyHidden,
	Text,
	type RoomColumn,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { BoardRow } from "./BoardRow.tsx";
import {
	TIERS_MAX,
	addTier,
	pageSections,
	sectionsOf,
	type BoardState,
	type RankWindow,
} from "./model.ts";
import { TierEmpty, TierHead } from "./Tier.tsx";
import type { BoardEdit } from "./useBoard.ts";

const BOARD = copy.draftBoard.board;
const COLUMNS = copy.draftBoard.columns;
const SPAN = 6;
const PAGE_SIZE = 50;

const HEAD: RoomColumn[] = [
	{
		key: "order",
		kind: "handle",
		label: <VisuallyHidden>{copy.ds.table.order}</VisuallyHidden>,
	},
	{ key: "rank", ...COLUMNS.rank },
	{ key: "prospect", align: "left", label: COLUMNS.prospect.label },
	{ key: "consensus", ...COLUMNS.consensus, tip: COLUMNS.difference.tip },
	{ key: "tier", align: "left", label: COLUMNS.tier.label },
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
	},
];

type Props = {
	state: BoardState;
	edit: BoardEdit;
	prospects: Map<number, BoardProspect>;
};

const Tiers = ({
	state,
	edit,
	prospects,
	window,
}: Props & { window: RankWindow }) => (
	<TableShell scroll>
		<RoomHead columns={HEAD} />
		{pageSections(sectionsOf(state), window).map((section) => (
			<tbody key={section.tier.id}>
				<TierHead
					section={section}
					span={SPAN}
					removable={state.tiers.length > 1}
					edit={edit}
				/>
				{section.size === 0 ? (
					<TierEmpty tier={section.tier.id} span={SPAN} />
				) : null}
				{section.rows.map(({ entry, rank }) => {
					const prospect = prospects.get(entry.pid);
					return prospect ? (
						<BoardRow
							key={entry.pid}
							entry={entry}
							rank={rank}
							prospect={prospect}
							tiers={state.tiers}
							edit={edit}
						/>
					) : null;
				})}
			</tbody>
		))}
	</TableShell>
);

const windowOf = (entries: BoardState["entries"], shown: typeof entries) => {
	const first = shown[0];
	const from = first ? entries.indexOf(first) + 1 : 1;
	return { from, to: from + shown.length - 1 };
};

// The user's own ranking, grouped in tiers of players worth about the same pick. Rows are dragged within it, and players dragged in from the pool
export const Board = (props: Props) => {
	const { state, edit } = props;
	const { shown, pager } = usePages(state.entries, PAGE_SIZE);
	return (
		<Panel
			title={BOARD.title}
			sub={BOARD.sub}
			meta={fill(BOARD.count, { count: state.entries.length })}
			actions={
				<Button
					variant="quiet"
					disabled={state.tiers.length >= TIERS_MAX}
					reason={copy.draftBoard.unavailable.maxTiers}
					onClick={() => void edit(addTier)}
				>
					<Icon name="plus" />
					{BOARD.addTier}
				</Button>
			}
			flush
		>
			<SortableContext
				items={state.entries.map((e) => String(e.pid))}
				strategy={verticalListSortingStrategy}
			>
				<Tiers {...props} window={windowOf(state.entries, shown)} />
			</SortableContext>
			<PanelFoot>
				<Text tone="muted">
					{state.entries.length === 0 ? BOARD.empty : BOARD.hint}
				</Text>
				{pager}
			</PanelFoot>
		</Panel>
	);
};
