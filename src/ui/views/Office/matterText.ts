import { countText } from "../../../common/countText.ts";
import type { Matter, MatterValues } from "../../../common/officeTypes.ts";
import { copy, fill } from "../../copy.ts";

type Noun = { one: string; other: string };

const NOUNS: Record<string, Noun> = copy.office.matters.nouns;

// A count named after a noun in the catalog reads as "3 picks", every other value passes through
const shown = ([name, value]: [string, string | number]) => {
	const noun = NOUNS[name];
	return [
		name,
		noun && typeof value === "number"
			? countText(value, noun.one, noun.other)
			: value,
	] as const;
};

const valuesText = (values: MatterValues) =>
	Object.fromEntries(Object.entries(values).map(shown));

export const matterText = (matter: Matter) => {
	const { title, detail, action } = copy.office.matters.items[matter.key];
	return { title, action, detail: fill(detail, valuesText(matter.values)) };
};
