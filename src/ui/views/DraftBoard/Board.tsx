import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
	Button,
	Icon,
	RoomHead,
	Stack,
	TableShell,
	VisuallyHidden,
	WorkspacePane,
	usePages,
	type RoomColumn,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { copy } from "../../copy.ts";
import { BoardRow, type PickAction } from "./BoardRow.tsx";
import { Coverage } from "./Coverage.tsx";
import {
	TIERS_MAX,
	addTier,
	pageSections,
	sectionsOf,
	type BoardState,
	type RankWindow,
} from "./model.ts";
import { TierEmpty, TierHead } from "./Tier.tsx";
import type { Room } from "./useRoom.ts";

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
	{ key: "consensus", ...COLUMNS.consensus },
	{ key: "diff", ...COLUMNS.diff },
	{
		key: "actions",
		label: <VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>,
	},
];

type BoardProps = { room: Room; pick?: PickAction };

const Tiers = ({ room, pick, window }: BoardProps & { window: RankWindow }) => (
	<TableShell>
		<RoomHead columns={HEAD} />
		{pageSections(sectionsOf(room.state), window).map((section) => (
			<tbody key={section.tier.id}>
				<TierHead
					section={section}
					span={SPAN}
					removable={room.state.tiers.length > 1}
					edit={room.edit}
				/>
				{section.size === 0 ? (
					<TierEmpty tier={section.tier.id} span={SPAN} />
				) : null}
				{section.rows.map(({ entry, rank }) => {
					const p = room.prospects.get(entry.pid);
					return p ? (
						<BoardRow
							key={entry.pid}
							entry={entry}
							rank={rank}
							p={p}
							room={room}
							pick={pick}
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

const AddTier = ({ room }: { room: Room }) => (
	<Button
		variant="quiet"
		disabled={room.state.tiers.length >= TIERS_MAX}
		reason={copy.draftBoard.unavailable.maxTiers}
		onClick={() => void room.edit(addTier)}
	>
		<Icon name="plus" />
		{BOARD.addTier}
	</Button>
);

// The user's own ranking, grouped in tiers of players worth about the same pick, with how it covers each position at its foot. Rows are dragged within it, and prospects dragged in from the pool
export const BoardPane = ({ room, pick }: BoardProps) => {
	const { entries } = room.state;
	const { shown, pager } = usePages(entries, PAGE_SIZE, "", "board");
	return (
		<WorkspacePane
			title={BOARD.title}
			sub={countText(entries.length, BOARD.ranked)}
			actions={<AddTier room={room} />}
			footer={
				<Stack gap="sm">
					{pager}
					<Coverage room={room} />
				</Stack>
			}
		>
			<SortableContext
				items={entries.map((e) => String(e.pid))}
				strategy={verticalListSortingStrategy}
			>
				<Tiers room={room} pick={pick} window={windowOf(entries, shown)} />
			</SortableContext>
		</WorkspacePane>
	);
};
