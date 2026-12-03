import { signed } from "@fne/kernel";
import { useSortable } from "@dnd-kit/sortable";
import clsx from "clsx";
import { useState, type CSSProperties } from "react";
import {
	BOARD_TAGS,
	type BoardEntry,
	type BoardProspect,
	type BoardTag,
	type BoardTier,
} from "../../../common/draftBoard.ts";
import {
	NoteDialog,
	NoteLine,
	noteLabel,
} from "../../components/NoteDialog.tsx";
import {
	Icon,
	Menu,
	Select,
	Tag,
	TeamMark,
	Text,
	type MenuItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { playerUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { ProspectCell } from "./columns.tsx";
import { assignTier, differenceOf, removeEntry, setTag } from "./model.ts";
import type { BoardEdit } from "./useBoard.ts";

const BOARD = copy.draftBoard.board;

const TAG_ICON = {
	must: "starFilled",
	sleeper: "star",
	avoid: "alert",
} as const;

const DraftedBy = ({
	drafted,
}: {
	drafted: NonNullable<BoardProspect["drafted"]>;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<Text tone="sub" className="db-line">
			{BOARD.drafted}
			<TeamMark team={markOfInfo(teamInfoCache[drafted.tid])} size="sm" />
			{fill(BOARD.draftedPick, drafted)}
		</Text>
	);
};

// The tag and the note sit under the name, so a row stays one line wide and still says what the user thinks of him
const RowDetail = ({
	entry,
	p,
}: {
	entry: BoardEntry | undefined;
	p: BoardProspect;
}) => (
	<>
		{entry?.tag ? (
			<span className="dr-tag" data-tag={entry.tag}>
				<Tag tone={entry.tag === "avoid" ? "alert" : "neutral"}>
					{BOARD.tags[entry.tag]}
				</Tag>
			</span>
		) : null}
		{p.note ? (
			<Text tone="sub" className="db-note">
				<NoteLine note={p.note} />
			</Text>
		) : null}
		{p.drafted ? <DraftedBy drafted={p.drafted} /> : null}
	</>
);

const Difference = ({ value }: { value: number | undefined }) =>
	value === undefined ? null : (
		<span
			className={clsx(
				"dr-diff",
				value > 0 && "dr-diff-up",
				value < 0 && "dr-diff-down",
			)}
		>
			{signed(value)}
		</span>
	);

export const TierSelect = ({
	pid,
	tier,
	label,
	tiers,
	onChange,
}: {
	pid: number;
	tier: number;
	label: string;
	tiers: BoardTier[];
	onChange: (pid: number, tier: number) => void;
}) => (
	<Select
		className="dr-tier-select"
		aria-label={label}
		value={tier}
		onChange={(event) => onChange(pid, Number(event.target.value))}
	>
		{tiers.map((t, index) => (
			<option key={t.id} value={t.id}>
				{t.name || fill(BOARD.tierShort, { number: index + 1 })}
			</option>
		))}
	</Select>
);

const tagItems = (entry: BoardEntry, edit: BoardEdit): MenuItem[] =>
	BOARD_TAGS.map((tag: BoardTag) => ({
		id: tag,
		label: BOARD.tags[tag],
		title: BOARD.tagTips[tag],
		icon: TAG_ICON[tag],
		checked: entry.tag === tag,
		onSelect: () =>
			void edit((state) =>
				setTag(state, entry.pid, entry.tag === tag ? undefined : tag),
			),
	}));

const RowMenu = ({
	entry,
	p,
	edit,
	onNote,
}: {
	entry: BoardEntry;
	p: BoardProspect;
	edit: BoardEdit;
	onNote: () => void;
}) => (
	<Menu
		label={fill(BOARD.rowMenu, { name: p.name })}
		items={[
			{
				id: "profile",
				label: BOARD.profile,
				icon: "scouting",
				href: playerUrl(p.pid),
			},
			{ id: "note", label: noteLabel(p.note), icon: "edit", onSelect: onNote },
			...tagItems(entry, edit),
			{
				id: "remove",
				label: BOARD.remove,
				icon: "trash",
				danger: true,
				onSelect: () => void edit((state) => removeEntry(state, entry.pid)),
			},
		]}
	/>
);

// Only the vertical move is kept, so a row slides along its column
const rowStyle = (
	transform: { y: number } | null,
	transition: string | undefined,
): CSSProperties | undefined =>
	transform
		? { transform: `translate3d(0, ${transform.y}px, 0)`, transition }
		: undefined;

const Handle = ({
	sortable,
	name,
}: {
	sortable: ReturnType<typeof useSortable>;
	name: string;
}) => (
	<td className="ds-handle">
		<button
			type="button"
			ref={sortable.setActivatorNodeRef}
			{...sortable.attributes}
			{...sortable.listeners}
			aria-label={fill(BOARD.move, { name })}
		>
			<Icon name="selector" />
		</button>
	</td>
);

export const BoardRow = ({
	entry,
	rank,
	prospect,
	tiers,
	edit,
}: {
	entry: BoardEntry;
	rank: number;
	prospect: BoardProspect;
	tiers: BoardTier[];
	edit: BoardEdit;
}) => {
	const sortable = useSortable({ id: String(entry.pid) });
	const [noteOpen, setNoteOpen] = useState(false);
	const ranked = prospect.drafted === undefined;
	return (
		<tr
			ref={sortable.setNodeRef}
			style={rowStyle(sortable.transform, sortable.transition)}
			className={clsx(
				sortable.isDragging && "ds-dragging",
				!ranked && "db-drafted",
			)}
		>
			<Handle sortable={sortable} name={prospect.name} />
			<td>{rank}</td>
			<td className="ds-left">
				<ProspectCell
					p={prospect}
					detail={<RowDetail entry={entry} p={prospect} />}
				/>
			</td>
			<td>
				{ranked ? (
					<span className="dr-consensus">
						{prospect.publicRank}
						<Difference value={differenceOf(rank, prospect.publicRank)} />
					</span>
				) : null}
			</td>
			<td className="ds-left">
				<TierSelect
					pid={entry.pid}
					tier={entry.tier}
					label={fill(BOARD.tierLabel, { name: prospect.name })}
					tiers={tiers}
					onChange={(pid, tier) =>
						void edit((state) => assignTier(state, pid, tier))
					}
				/>
			</td>
			<td>
				<RowMenu
					entry={entry}
					p={prospect}
					edit={edit}
					onNote={() => setNoteOpen(true)}
				/>
				<NoteDialog
					open={noteOpen}
					onClose={() => setNoteOpen(false)}
					info={{ type: "player", pid: prospect.pid }}
					note={prospect.note}
					title={fill(copy.draftBoard.note.title, { name: prospect.name })}
				/>
			</td>
		</tr>
	);
};
