import { copy } from "../../copy.ts";
import { type DepthPlayer, type LineupSlot, gradeOf } from "@fne/football";
import type { Option } from "@fne/ui";

export const POSITION_TITLE: Record<string, string> = copy.depth.positions;

export const POSITION_TABS: Option<string>[] = Object.keys(POSITION_TITLE).map(
	(pos) => ({ id: pos, label: pos }),
);

// Returners are picked from other positions by design, so filling the slot from elsewhere is never out of position
const RETURNERS = new Set(["KR", "PR"]);

export const slotName = (pos: string, index: number) => `${pos}${index + 1}`;

export const isReturner = (pos: string) => RETURNERS.has(pos);

// Players listed at the position plus whoever holds a starting slot, since the rest of the roster only matters when filling from elsewhere
export const isShownByDefault = (
	p: DepthPlayer,
	pos: string,
	index: number,
	starters: number,
) => RETURNERS.has(pos) || p.pos === pos || index < starters;

// The shown rows were reordered among themselves, so they go back into the slots they held in the full depth chart and every hidden player keeps his place
export const mergeShown = (
	all: DepthPlayer[],
	shown: DepthPlayer[],
	reordered: DepthPlayer[],
) => {
	const shownPids = new Set(shown.map((p) => p.pid));
	let next = 0;
	return all.map((p) => (shownPids.has(p.pid) ? reordered[next++]! : p));
};

export const isOutOfPosition = (slot: LineupSlot) =>
	slot.pid !== undefined &&
	!RETURNERS.has(slot.pos) &&
	slot.listedPos !== slot.pos;

const WEAK_GRADES = new Set(["D", "F"]);

export const isBelowAverage = (slot: LineupSlot) =>
	slot.ability !== undefined &&
	slot.reference !== undefined &&
	WEAK_GRADES.has(gradeOf(slot.ability, slot.reference));

export const SIDE_LABEL: Record<LineupSlot["side"], string> =
	copy.players.shared.sides;
