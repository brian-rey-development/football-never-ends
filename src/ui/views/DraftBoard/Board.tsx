import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	Button,
	Icon,
	Panel,
	TableShell,
	Tip,
	usePages,
	VisuallyHidden,
	Text,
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

const Head = () => (
	<thead>
		<tr>
			<th className="ds-handle">
				<VisuallyHidden>{copy.ds.table.order}</VisuallyHidden>
			</th>
			<th>
				<Tip tip={COLUMNS.rank.tip}>{COLUMNS.rank.label}</Tip>
			</th>
			<th className="ds-left">{COLUMNS.prospect.label}</th>
			<th>
				<Tip tip={COLUMNS.difference.tip}>{COLUMNS.consensus.label}</Tip>
			</th>
			<th className="ds-left">{COLUMNS.tier.label}</th>
			<th>
				<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
			</th>
		</tr>
	</thead>
);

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
		<Head />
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
					onClick={() => void edit(addTier)}
				>
					<Icon name="plus" />
					{BOARD.addTier}
				</Button>
			}
			flush
			className="dr-panel"
		>
			<SortableContext
				items={state.entries.map((e) => String(e.pid))}
				strategy={verticalListSortingStrategy}
			>
				<Tiers {...props} window={windowOf(state.entries, shown)} />
			</SortableContext>
			<div className="dr-foot">
				<Text tone="muted">
					{state.entries.length === 0 ? BOARD.empty : BOARD.hint}
				</Text>
				{pager}
			</div>
		</Panel>
	);
};
