import { useSortable } from "@dnd-kit/sortable";
import { useState, type CSSProperties } from "react";
import {
	BOARD_TAGS,
	type BoardEntry,
	type BoardProspect,
	type BoardTag,
} from "../../../common/draftBoard.ts";
import {
	NoteDialog,
	NoteLine,
	noteLabel,
} from "../../components/NoteDialog.tsx";
import {
	Button,
	Menu,
	RankShift,
	RoomCell,
	RoomHandle,
	RoomRow,
	RowNote,
	RowTag,
	Tag,
	TeamMark,
	type MenuItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { playerUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { ProspectCell } from "./columns.tsx";
import {
	assignTier,
	differenceOf,
	sectionsOf,
	setTag,
	tierName,
} from "./model.ts";
import { inspectOf, type Room } from "./useRoom.ts";

const BOARD = copy.draftBoard.board;

const TAG_ICON = {
	must: "starFilled",
	sleeper: "star",
	avoid: "alert",
} as const;

// What the live draft lets a board row do while the user's pick is on the clock
export type PickAction = {
	onClock: boolean;
	busy: boolean;
	draft: (pid: number) => void;
};

const DraftedBy = ({
	drafted,
}: {
	drafted: NonNullable<BoardProspect["drafted"]>;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const team = teamInfoCache[drafted.tid];
	return (
		<RowNote tone="sub">
			{BOARD.drafted}
			<TeamMark team={markOfInfo(team)} size="sm" />
			{fill(BOARD.draftedPick, { ...drafted, team: team?.abbrev ?? "" })}
		</RowNote>
	);
};

// The tag and the note sit under the name, so a row stays narrow and still says what the user thinks of him
const RowDetail = ({ entry, p }: { entry: BoardEntry; p: BoardProspect }) => (
	<>
		{entry.tag ? (
			<RowTag>
				<Tag tone={entry.tag === "avoid" ? "alert" : "neutral"}>
					{BOARD.tags[entry.tag]}
				</Tag>
			</RowTag>
		) : null}
		{p.note ? (
			<RowNote tone="sub">
				<NoteLine note={p.note} />
			</RowNote>
		) : null}
		{p.drafted ? <DraftedBy drafted={p.drafted} /> : null}
	</>
);

const tagItems = (entry: BoardEntry, room: Room): MenuItem[] =>
	BOARD_TAGS.map((tag: BoardTag) => ({
		id: tag,
		label: BOARD.tags[tag],
		title: BOARD.tagTips[tag],
		icon: TAG_ICON[tag],
		checked: entry.tag === tag,
		onSelect: () =>
			void room.edit((state) =>
				setTag(state, entry.pid, entry.tag === tag ? undefined : tag),
			),
	}));

// The tier is changed here or by dragging, so a row carries no tier control of its own
const tierItems = (entry: BoardEntry, room: Room): MenuItem[] =>
	sectionsOf(room.state)
		.filter((section) => section.tier.id !== entry.tier)
		.map((section) => ({
			id: `tier-${section.tier.id}`,
			label: fill(BOARD.moveTo, {
				tier: tierName(section.tier, section.index),
			}),
			icon: "tiers",
			onSelect: () =>
				void room.edit((state) =>
					assignTier(state, entry.pid, section.tier.id),
				),
		}));

const rowItems = (
	entry: BoardEntry,
	p: BoardProspect,
	room: Room,
	onNote: () => void,
): MenuItem[] => [
	{
		id: "profile",
		label: BOARD.profile,
		icon: "scouting",
		href: playerUrl(p.pid),
	},
	{ id: "note", label: noteLabel(p.note), icon: "edit", onSelect: onNote },
	...tagItems(entry, room),
	...tierItems(entry, room),
	{
		id: "remove",
		label: BOARD.remove,
		icon: "trash",
		danger: true,
		onSelect: () => void room.actions.remove(entry.pid),
	},
];

const RowActions = ({
	entry,
	p,
	room,
	pick,
}: {
	entry: BoardEntry;
	p: BoardProspect;
	room: Room;
	pick: PickAction | undefined;
}) => {
	const [noteOpen, setNoteOpen] = useState(false);
	return (
		<>
			{pick?.onClock && !p.drafted ? (
				<Button busy={pick.busy} onClick={() => pick.draft(p.pid)}>
					{copy.draft.prospects.draft}
				</Button>
			) : null}
			<Menu
				label={fill(BOARD.rowMenu, { name: p.name })}
				items={rowItems(entry, p, room, () => setNoteOpen(true))}
			/>
			<NoteDialog
				open={noteOpen}
				onClose={() => setNoteOpen(false)}
				info={{ type: "player", pid: p.pid }}
				note={p.note}
				title={fill(copy.draftBoard.note.title, { name: p.name })}
			/>
		</>
	);
};

// Only the vertical move is kept, so a row slides along its column
const rowStyle = (
	transform: { y: number } | null,
	transition: string | undefined,
): CSSProperties | undefined =>
	transform
		? { transform: `translate3d(0, ${transform.y}px, 0)`, transition }
		: undefined;

const Diff = ({ rank, p }: { rank: number; p: BoardProspect }) =>
	p.drafted ? null : (
		<RankShift rank={null} shift={differenceOf(rank, p.publicRank)} />
	);

export const BoardRow = ({
	entry,
	rank,
	p,
	room,
	pick,
}: {
	entry: BoardEntry;
	rank: number;
	p: BoardProspect;
	room: Room;
	pick: PickAction | undefined;
}) => {
	const sortable = useSortable({ id: String(entry.pid) });
	return (
		<RoomRow
			ref={sortable.setNodeRef}
			style={rowStyle(sortable.transform, sortable.transition)}
			dragging={sortable.isDragging}
			struck={p.drafted !== undefined}
			inspect={inspectOf(room, p.pid)}
		>
			<RoomHandle
				ref={sortable.setActivatorNodeRef}
				{...sortable.attributes}
				{...sortable.listeners}
				label={fill(BOARD.move, { name: p.name })}
			/>
			<RoomCell>{rank}</RoomCell>
			<RoomCell align="left">
				<ProspectCell p={p} detail={<RowDetail entry={entry} p={p} />} />
			</RoomCell>
			<RoomCell>{p.drafted ? null : p.publicRank}</RoomCell>
			<RoomCell>
				<Diff rank={rank} p={p} />
			</RoomCell>
			<RoomCell>
				<RowActions entry={entry} p={p} room={room} pick={pick} />
			</RoomCell>
		</RoomRow>
	);
};
