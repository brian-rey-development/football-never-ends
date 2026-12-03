import { copy } from "../../copy.ts";
const POSITIONS: Record<string, { one: string; many: string }> =
	copy.players.shared.positions;

export const positionName = (pos: string) => POSITIONS[pos]?.one ?? pos;

const PROPER_WORD = /^[A-Z][a-z]*-[A-Z]|^[A-Z]{2,}$/;

// "Player of the Year" is read as "Player of the year", while compounds such as "All-America" and abbreviations are names and keep their capitals
export const awardText = (type: string) =>
	type
		.split(" ")
		.map((word, i) =>
			i === 0 || PROPER_WORD.test(word) ? word : word.toLowerCase(),
		)
		.join(" ");
