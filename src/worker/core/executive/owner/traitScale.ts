import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";

// How many standard deviations of the league's spread a trait sits from the norm, so a constant can say "per standard deviation" and a norm owner always gives zero
export const sdsFrom = (value: number) =>
	(value - ATTRIBUTE_CENTER) / ATTRIBUTE_SPREAD;

// 1 at the norm, so an effect scaled by it is the old behavior for a norm owner
export const weightOf = (value: number) => value / ATTRIBUTE_CENTER;
