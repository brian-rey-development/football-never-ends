import type { DraftSlot } from "@fne/football";
import { copy, fill } from "../../copy.ts";

export const openSlots = (order: DraftSlot[]) =>
	order.filter((slot) => slot.selection === undefined);

export const madeSlots = (order: DraftSlot[]) =>
	order.filter((slot) => slot.selection !== undefined);

export const isUserSlot = (slot: DraftSlot, userTids: number[]) =>
	userTids.includes(slot.tid);

export const nextUserSlot = (order: DraftSlot[], userTids: number[]) =>
	openSlots(order).find((slot) => isUserSlot(slot, userTids));

// How many picks other teams make before this one, so 0 means it is on the clock
export const picksAway = (order: DraftSlot[], target: DraftSlot) =>
	openSlots(order).findIndex((slot) => slot.key === target.key);

// Simming to a later pick lets the AI make every user pick on the way, which the user has to agree to first
export const userPicksBefore = (
	order: DraftSlot[],
	target: DraftSlot,
	userTids: number[],
) =>
	openSlots(order)
		.slice(0, Math.max(0, picksAway(order, target)))
		.filter((slot) => isUserSlot(slot, userTids)).length;

export const pickLabel = (slot: Pick<DraftSlot, "round" | "pick">) =>
	fill(copy.draft.pickLabel, { round: slot.round, pick: slot.pick });
