import { type Range } from "@fne/kernel";
import { useState } from "react";
import {
	BOARD_TAGS,
	type BoardEntry,
	type BoardProspect,
	type BoardTag,
	type BoardTier,
} from "../../../common/draftBoard.ts";
import { isEvaluated } from "@fne/football";
import {
	Button,
	KeyValues,
	SectionHeading,
	Select,
	SideSheet,
	StatGrid,
	TextLink,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { playerUrl } from "../../util/links.ts";
import { TierSelect } from "./BoardRow.tsx";
import { Role } from "./columns.tsx";
import { assignTier, removeEntry, setTag } from "./model.ts";
import { PlayerNote } from "./PlayerNote.tsx";
import type { BoardEdit } from "./useBoard.ts";
import { RangeTrack } from "../../components/domain/RangeTrack.tsx";

const INSPECT = copy.draftBoard.inspect;
const BOARD = copy.draftBoard.board;
const POSITIONS = copy.players.shared.positions as Record<
	string,
	{ one: string } | undefined
>;
const NO_TAG = "";

const tagOf = (value: string): BoardTag | undefined =>
	BOARD_TAGS.find((tag) => tag === value);

type Placed = { entry: BoardEntry; rank: number } | undefined;

const Track = ({
	range,
	reference,
}: {
	range: Range | undefined;
	reference: number | undefined;
}) =>
	range && isEvaluated(range) ? (
		<RangeTrack range={[range.lo, range.hi]} reference={reference} />
	) : null;

const Assessment = ({
	p,
	starterOvr,
}: {
	p: BoardProspect;
	starterOvr: number | undefined;
}) => (
	<StatGrid
		size="sm"
		items={[
			{
				label: INSPECT.current,
				value: (
					<Role
						pos={p.pos}
						range={p.ovr}
						unknownTip={copy.scouting.unknownAbilityTip}
					/>
				),
				bar: <Track range={p.ovr} reference={starterOvr} />,
			},
			...(p.pot
				? [
						{
							label: INSPECT.potential,
							value: (
								<Role
									pos={p.pos}
									range={p.pot}
									unknownTip={copy.scouting.unknownPotentialTip}
								/>
							),
							bar: <Track range={p.pot} reference={starterOvr} />,
						},
					]
				: []),
		]}
	/>
);

const TagField = ({ entry, edit }: { entry: BoardEntry; edit: BoardEdit }) => (
	<label className="dr-field">
		<span>{INSPECT.tag}</span>
		<Select
			value={entry.tag ?? NO_TAG}
			onChange={(event) =>
				void edit((state) =>
					setTag(state, entry.pid, tagOf(event.target.value)),
				)
			}
		>
			<option value={NO_TAG}>{BOARD.tags.none}</option>
			{BOARD_TAGS.map((tag) => (
				<option key={tag} value={tag}>
					{BOARD.tags[tag]}
				</option>
			))}
		</Select>
	</label>
);

// Off the board, the tier is picked first and the player is added into it. On the board, a new tier moves him at once
const Placement = ({
	p,
	placed,
	tiers,
	edit,
}: {
	p: BoardProspect;
	placed: Placed;
	tiers: BoardTier[];
	edit: BoardEdit;
}) => {
	const [pending, setPending] = useState(tiers[0]?.id ?? 0);
	const entry = placed?.entry;
	const onTier = (pid: number, tier: number) =>
		entry
			? void edit((state) => assignTier(state, pid, tier))
			: setPending(tier);
	return (
		<div className="dr-placement">
			<label className="dr-field">
				<span>{INSPECT.assignTier}</span>
				<TierSelect
					pid={p.pid}
					tier={entry?.tier ?? pending}
					label={INSPECT.assignTier}
					tiers={tiers}
					onChange={onTier}
				/>
			</label>
			{entry ? <TagField entry={entry} edit={edit} /> : null}
			{entry ? (
				<Button onClick={() => void edit((state) => removeEntry(state, p.pid))}>
					{INSPECT.remove}
				</Button>
			) : (
				<Button
					variant="primary"
					onClick={() =>
						void edit((state) => assignTier(state, p.pid, pending))
					}
				>
					{INSPECT.add}
				</Button>
			)}
		</div>
	);
};

const Head = ({ p, draftYear }: { p: BoardProspect; draftYear: number }) => (
	<header className="dr-inspect-head">
		<span className="dr-eyebrow">
			{fill(INSPECT.context, {
				college: p.college ?? "",
				position: POSITIONS[p.pos]?.one ?? p.pos,
			})}
		</span>
		<h2 className="dr-inspect-name">{p.name}</h2>
		<Text tone="muted">{fill(INSPECT.prospect, { season: draftYear })}</Text>
	</header>
);

const Body = ({
	p,
	placed,
	tiers,
	edit,
	draftYear,
	starterOvr,
}: {
	p: BoardProspect;
	placed: Placed;
	tiers: BoardTier[];
	edit: BoardEdit;
	draftYear: number;
	starterOvr: number | undefined;
}) => (
	<div className="dr-inspect">
		<Head p={p} draftYear={draftYear} />
		<KeyValues
			items={[
				{
					label: INSPECT.consensus,
					value: p.drafted
						? ""
						: fill(INSPECT.consensusValue, { rank: p.publicRank }),
				},
				{ label: INSPECT.round, value: p.round },
				{
					label: INSPECT.yourRank,
					value: placed
						? fill(INSPECT.consensusValue, { rank: placed.rank })
						: INSPECT.notRanked,
				},
			]}
		/>
		<SectionHeading>{INSPECT.assessment}</SectionHeading>
		<Assessment p={p} starterOvr={starterOvr} />
		<TextLink href={playerUrl(p.pid)}>{INSPECT.profile}</TextLink>
		<SectionHeading>{INSPECT.placement}</SectionHeading>
		<Placement key={p.pid} p={p} placed={placed} tiers={tiers} edit={edit} />
		<SectionHeading>{INSPECT.note}</SectionHeading>
		<PlayerNote p={p} />
	</div>
);

// A quick look at one prospect beside the room, with what a pick decision needs. The full profile stays one link away
export const Inspect = ({
	p,
	placed,
	tiers,
	edit,
	draftYear,
	starterOvr,
	onClose,
}: {
	p: BoardProspect | undefined;
	placed: Placed;
	tiers: BoardTier[];
	edit: BoardEdit;
	draftYear: number;
	starterOvr: number | undefined;
	onClose: () => void;
}) => (
	<SideSheet
		open={p !== undefined}
		onClose={onClose}
		label={p ? fill(INSPECT.label, { name: p.name }) : ""}
	>
		{p ? (
			<Body
				p={p}
				placed={placed}
				tiers={tiers}
				edit={edit}
				draftYear={draftYear}
				starterOvr={starterOvr}
			/>
		) : null}
	</SideSheet>
);
