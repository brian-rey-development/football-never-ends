import { attributesFirst } from "./attributesFirst.ts";
import { attributesSecond } from "./attributesSecond.ts";
import { attributesThird } from "./attributesThird.ts";

export const gameAttributes = {
	type: "object",
	properties: {
		...attributesFirst,
		...attributesSecond,
		...attributesThird,
	},
};
