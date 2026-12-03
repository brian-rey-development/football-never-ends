import { useDroppable } from "@dnd-kit/core";
import clsx from "clsx";
import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { countText } from "../../../common/countText.ts";
import { Menu } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { BoardEdit } from "./useBoard.ts";
import {
	TIER_NAME_MAX,
	defaultTierName,
	removeTier,
	renameTier,
	tierDropId,
	tierEndDropId,
	type TierSection,
} from "./model.ts";

const BOARD = copy.draftBoard.board;
const MIN_NAME_SIZE = 6;
// The first tier's bar is the accent at full strength, and each tier below fades toward the line color
const TIER_MIX_TOP = 100;
const TIER_MIX_STEP = 25;
const TIER_MIX_FLOOR = 20;

export const tierMix = (index: number) =>
	`${Math.max(TIER_MIX_FLOOR, TIER_MIX_TOP - index * TIER_MIX_STEP)}%`;

const TierName = ({
	section,
	edit,
}: {
	section: TierSection;
	edit: BoardEdit;
}) => {
	const [text, setText] = useState(section.name);
	const commit = () => {
		const next = text.trim().slice(0, TIER_NAME_MAX);
		const stored = next === defaultTierName(section.index) ? "" : next;
		if (stored === section.tier.name) {
			setText(section.name);
			return;
		}
		void edit((state) => renameTier(state, section.tier.id, stored));
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Enter") {
			event.currentTarget.blur();
		}
	};
	return (
		<input
			className="db-tier-name"
			value={text}
			size={Math.max(text.length, MIN_NAME_SIZE)}
			maxLength={TIER_NAME_MAX}
			aria-label={fill(BOARD.tierRename, { number: section.index + 1 })}
			onChange={(event) => setText(event.target.value)}
			onBlur={commit}
			onKeyDown={onKeyDown}
		/>
	);
};

const TierMenu = ({
	section,
	edit,
}: {
	section: TierSection;
	edit: BoardEdit;
}) => (
	<Menu
		label={fill(BOARD.tierMenu, { name: section.name })}
		items={[
			{
				id: "remove",
				label: BOARD.removeTier,
				icon: "trash",
				danger: true,
				onSelect: () =>
					void edit((state) => removeTier(state, section.tier.id)),
			},
		]}
	/>
);

// The header row is also where a player can be dropped to land at the top of the tier
export const TierHead = ({
	section,
	span,
	removable,
	edit,
}: {
	section: TierSection;
	span: number;
	removable: boolean;
	edit: BoardEdit;
}) => {
	const { setNodeRef, isOver } = useDroppable({
		id: tierDropId(section.tier.id),
	});
	return (
		<tr
			ref={setNodeRef}
			className={clsx("db-tier", isOver && "db-tier-over")}
			style={{ "--dr-tier-mix": tierMix(section.index) } as CSSProperties}
		>
			<td colSpan={span}>
				<div className="db-tier-head">
					<TierName
						key={`${section.tier.id}:${section.name}`}
						section={section}
						edit={edit}
					/>
					<span className="dr-tier-count">
						{countText(section.size, "prospect")}
					</span>
					{removable ? <TierMenu section={section} edit={edit} /> : null}
				</div>
			</td>
		</tr>
	);
};

export const TierEmpty = ({ tier, span }: { tier: number; span: number }) => {
	const { setNodeRef, isOver } = useDroppable({ id: tierEndDropId(tier) });
	return (
		<tr ref={setNodeRef} className="db-tier-empty">
			<td colSpan={span}>
				<div className={clsx("dr-drop", isOver && "dr-drop-over")}>
					{BOARD.tierEmpty}
				</div>
			</td>
		</tr>
	);
};
