import type { PlayerStance } from "../../../../common/meetingsTypes.ts";
import { ATTRIBUTE_CENTER } from "../kernel/attributes/engine.ts";

// A GM calls his own best players untouchable, so the top tenth of his roster by value
export const UNTOUCHABLE_SHARE = 0.1;
// Below this share of the roster he would hear an offer, and below it he lets the player go
const AVAILABLE_FROM_SHARE = 0.55;
// How far a fully attached GM moves both lines down the roster, and a detached one up
const ENDOWMENT_REACH = 0.2;

// share is the player's place on the GM's roster by value, 0 for the best and 1 for the worst
export const stanceOf = (share: number, endowment: number): PlayerStance => {
	const shift = ENDOWMENT_REACH * (endowment - ATTRIBUTE_CENTER) * 2;
	if (share <= UNTOUCHABLE_SHARE + shift) {
		return "untouchable";
	}
	return share >= AVAILABLE_FROM_SHARE + shift ? "available" : "wouldListen";
};

export const rosterShare = (rank: number, size: number) =>
	size <= 1 ? 0 : rank / (size - 1);
