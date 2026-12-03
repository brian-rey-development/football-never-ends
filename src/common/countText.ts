import { helpers } from "./helpers.ts";

// "1 game", "2 games": the count and its noun always agree
export const countText = (n: number, singular: string, plural?: string) =>
	`${helpers.numberWithCommas(n)} ${helpers.plural(singular, n, plural)}`;
