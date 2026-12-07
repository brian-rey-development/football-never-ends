import { useEffect, useState } from "react";
import {
	BOARD_TAGS,
	type BoardEntry,
	type BoardProspect,
} from "../../../common/draftBoard.ts";
import { roleSpan } from "@fne/football";
import {
	Button,
	Cluster,
	CompactSelect,
	Icon,
	FormField,
	RangeEstimate,
	SectionHeading,
	SheetHead,
	SideSheet,
	Stack,
	StatGrid,
	TeamMark,
	Text,
	TextButton,
	TextLink,
} from "@fne/ui";
import { NoteDialog, noteLabel } from "../../components/NoteDialog.tsx";
import { RoleTrack } from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { roleText } from "../../util/gradeText.ts";
import { playerUrl } from "../../util/links.ts";
import { markOf } from "../CollegeProgram/parts.tsx";
import type { PickAction } from "./BoardRow.tsx";
import {
	assignTier,
	confidenceOf,
	differenceOf,
	estimateDomain,
	setTag,
	ticksOf,
	tierName,
} from "./model.ts";
import type { SaveStatus } from "./useBoard.ts";
import type { Room } from "./useRoom.ts";

const SHEET = copy.draftBoard.sheet;
const BOARD = copy.draftBoard.board;
const NO_TAG = "";
const ESTIMATE_STEP = 5;
const SAVED_FOR_MS = 2500;

type Placed = { entry: BoardEntry; rank: number } | undefined;

const College = ({ p }: { p: BoardProspect }) => (
	<Cluster gap="xs" nowrap>
		{p.collegeAbbrev ? (
			<TeamMark team={markOf(p.collegeAbbrev)} size="sm" />
		) : null}
		{p.college}
	</Cluster>
);

const Identity = ({ p }: { p: BoardProspect }) => (
	<SheetHead
		title={p.name}
		facts={[
			{ label: SHEET.position, value: p.pos },
			...(p.college
				? [{ label: SHEET.college, value: <College p={p} /> }]
				: []),
			{ label: SHEET.age, value: p.age },
		]}
		notice={
			p.drafted
				? fill(SHEET.drafted, { round: p.drafted.round, pick: p.drafted.pick })
				: undefined
		}
	/>
);

const SHIFT_TONE = { above: "better", below: "worse" } as const;

const Shift = ({ shift }: { shift: number }) => {
	if (shift === 0) {
		return <Text tone="muted">{SHEET.level}</Text>;
	}
	const side = shift > 0 ? "above" : "below";
	return (
		<Text tone={SHIFT_TONE[side]}>
			<Icon name={shift > 0 ? "arrowUp" : "arrowDown"} />
			{fill(SHEET[side], { count: Math.abs(shift) })}
		</Text>
	);
};

// Where the user ranks him beside where the league does, and how far apart the two are
const Ranking = ({ p, placed }: { p: BoardProspect; placed: Placed }) => (
	<Stack gap="sm">
		<StatGrid
			size="sm"
			columns={3}
			phone="keep"
			items={[
				{
					label: SHEET.yourRank,
					value: placed
						? fill(SHEET.rank, { rank: placed.rank })
						: SHEET.notRanked,
				},
				{
					label: SHEET.consensus,
					value: p.drafted
						? SHEET.none
						: fill(SHEET.rank, { rank: p.publicRank }),
				},
				{ label: SHEET.projected, value: p.drafted ? SHEET.none : p.round },
			]}
		/>
		{placed && !p.drafted ? (
			<Shift shift={differenceOf(placed.rank, p.publicRank)} />
		) : null}
	</Stack>
);

const CurrentRole = ({
	p,
	starterOvr,
}: {
	p: BoardProspect;
	starterOvr: number | undefined;
}) => {
	const span =
		starterOvr === undefined ? undefined : roleSpan(p.ovr, starterOvr);
	return (
		<Stack gap="xs">
			<Text tone="sub">{SHEET.role}</Text>
			{span ? (
				<>
					<strong>{roleText(span)}</strong>
					<RoleTrack span={span} />
				</>
			) : (
				<Text tone="muted">{copy.scouting.unknownAbilityTip}</Text>
			)}
		</Stack>
	);
};

const Potential = ({ p }: { p: BoardProspect }) => {
	const pot = p.pot;
	const domain = pot ? estimateDomain(pot.lo) : undefined;
	return (
		<Stack gap="xs">
			<Text tone="sub">{SHEET.potential}</Text>
			{pot && domain ? (
				<RangeEstimate
					range={[pot.lo, pot.hi]}
					likely={Math.round(pot.est)}
					step={ESTIMATE_STEP}
					domain={domain}
					ticks={ticksOf(domain)}
					rangeLabel={SHEET.range}
					confidence={SHEET.confidence[confidenceOf(pot)]}
				/>
			) : (
				<Text tone="muted">{copy.scouting.unknownPotentialTip}</Text>
			)}
		</Stack>
	);
};

// The scouts' read: the role he could fill now on a tier track and his potential as a range with its confidence, so he never looks more known than the reports allow
const Assessment = ({ p, room }: { p: BoardProspect; room: Room }) => (
	<Stack gap="sm">
		<SectionHeading>{SHEET.assessment}</SectionHeading>
		<CurrentRole p={p} starterOvr={room.view.references[p.pos]} />
		<Potential p={p} />
		<TextLink href={playerUrl(p.pid)}>{SHEET.fullReport}</TextLink>
	</Stack>
);

// A discreet word that the last change was saved, gone after a moment. Saves made before the sheet opened, such as an add from the pool, are not announced
const Saved = ({ saves }: { saves: SaveStatus }) => {
	const [opened] = useState(saves.count);
	const [shown, setShown] = useState(-1);
	useEffect(() => {
		if (saves.count === opened) {
			return;
		}
		setShown(saves.count);
		const timer = setTimeout(() => setShown(-1), SAVED_FOR_MS);
		return () => clearTimeout(timer);
	}, [saves.count, opened]);
	return (
		<span aria-live="polite">
			{shown === saves.count ? (
				<Text tone={saves.failed ? "worse" : "muted"}>
					{saves.failed ? SHEET.failed : SHEET.saved}
				</Text>
			) : null}
		</span>
	);
};

const TierField = ({
	value,
	room,
	onChange,
}: {
	value: number;
	room: Room;
	onChange: (tier: number) => void;
}) => (
	<FormField compact label={SHEET.tier}>
		<CompactSelect
			block
			value={value}
			onChange={(e) => onChange(Number(e.target.value))}
		>
			{room.state.tiers.map((tier, index) => (
				<option key={tier.id} value={tier.id}>
					{tierName(tier, index)}
				</option>
			))}
		</CompactSelect>
	</FormField>
);

const TagField = ({ entry, room }: { entry: BoardEntry; room: Room }) => (
	<FormField compact label={SHEET.tag}>
		<CompactSelect
			block
			value={entry.tag ?? NO_TAG}
			onChange={(e) =>
				void room.edit((state) =>
					setTag(
						state,
						entry.pid,
						BOARD_TAGS.find((t) => t === e.target.value),
					),
				)
			}
		>
			<option value={NO_TAG}>{BOARD.tags.none}</option>
			{BOARD_TAGS.map((tag) => (
				<option key={tag} value={tag}>
					{BOARD.tags[tag]}
				</option>
			))}
		</CompactSelect>
	</FormField>
);

const OnBoard = ({ entry, room }: { entry: BoardEntry; room: Room }) => (
	<>
		<TierField
			value={entry.tier}
			room={room}
			onChange={(tier) => void room.edit((s) => assignTier(s, entry.pid, tier))}
		/>
		<TagField entry={entry} room={room} />
	</>
);

// Off the board, the tier is chosen first and the prospect added into it
const OffBoard = ({ p, room }: { p: BoardProspect; room: Room }) => {
	const [tier, setTier] = useState(room.state.tiers[0]?.id ?? 0);
	return (
		<>
			<TierField value={tier} room={room} onChange={setTier} />
			<Cluster>
				<Button
					variant="primary"
					onClick={() => void room.edit((s) => assignTier(s, p.pid, tier))}
				>
					{SHEET.add}
				</Button>
			</Cluster>
		</>
	);
};

const BoardStatus = ({ onBoard }: { onBoard: boolean }) =>
	onBoard ? (
		<Text tone="better">
			<Icon name="check" />
			{SHEET.onBoard}
		</Text>
	) : (
		<Text tone="muted">{SHEET.offBoard}</Text>
	);

const Placement = ({
	p,
	placed,
	room,
}: {
	p: BoardProspect;
	placed: Placed;
	room: Room;
}) => (
	<Stack gap="sm">
		<Cluster spread>
			<SectionHeading>{SHEET.board}</SectionHeading>
			<Cluster>
				<Saved saves={room.saves} />
				<BoardStatus onBoard={placed !== undefined} />
			</Cluster>
		</Cluster>
		{placed ? (
			<OnBoard entry={placed.entry} room={room} />
		) : (
			<OffBoard key={p.pid} p={p} room={room} />
		)}
	</Stack>
);

const Notes = ({ p }: { p: BoardProspect }) => {
	const [open, setOpen] = useState(false);
	return (
		<Stack gap="xs">
			<Cluster spread>
				<SectionHeading>{SHEET.notes}</SectionHeading>
				<TextButton onClick={() => setOpen(true)}>
					{noteLabel(p.note)}
				</TextButton>
			</Cluster>
			<Text tone={p.note ? undefined : "muted"} as="p">
				{p.note ?? SHEET.noNotes}
			</Text>
			<NoteDialog
				open={open}
				onClose={() => setOpen(false)}
				info={{ type: "player", pid: p.pid }}
				note={p.note}
				title={fill(copy.draftBoard.note.title, { name: p.name })}
			/>
		</Stack>
	);
};

const placedOf = (room: Room, pid: number): Placed => {
	const at = room.state.entries.findIndex((e) => e.pid === pid);
	const entry = room.state.entries[at];
	return entry ? { entry, rank: at + 1 } : undefined;
};

const DraftButton = ({
	p,
	pick,
}: {
	p: BoardProspect;
	pick: PickAction | undefined;
}) =>
	pick?.onClock && !p.drafted ? (
		<Button
			variant="primary"
			busy={pick.busy}
			onClick={() => pick.draft(p.pid)}
		>
			{copy.draft.prospects.draft}
		</Button>
	) : undefined;

const Body = ({ p, room }: { p: BoardProspect; room: Room }) => {
	const placed = placedOf(room, p.pid);
	return (
		<Stack gap="lg">
			<Identity p={p} />
			<Ranking p={p} placed={placed} />
			<Assessment p={p} room={room} />
			<Placement p={p} placed={placed} room={room} />
			<Notes p={p} />
			{placed ? (
				<Cluster>
					<Button
						variant="danger"
						onClick={() => void room.actions.remove(p.pid)}
					>
						{SHEET.remove}
					</Button>
				</Cluster>
			) : null}
		</Stack>
	);
};

// A quick look at one prospect beside the board, docked and without a backdrop, so the board stays in reach. Who he is comes first, then how the scouts and the league rate him, then the board controls, which save as they change, so the close button is the only way out
export const ProspectSheet = ({
	room,
	pick,
}: {
	room: Room;
	pick?: PickAction;
}) => {
	const p =
		room.inspected === undefined
			? undefined
			: room.prospects.get(room.inspected);
	return (
		<SideSheet
			open={p !== undefined}
			onClose={room.close}
			label={p ? fill(SHEET.label, { name: p.name }) : ""}
			title={SHEET.title}
			actions={p ? <DraftButton p={p} pick={pick} /> : undefined}
			returnFocus={room.returnFocus}
		>
			{p ? <Body p={p} room={room} /> : null}
		</SideSheet>
	);
};
