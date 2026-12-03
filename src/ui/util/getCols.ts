import type { ColTable } from "../../common/cols/types.ts";
import {
	getCols as getSharedCols,
	hasCol as hasSharedCol,
} from "../../common/getCols.ts";
import type { Col } from "../../common/types/table.ts";
import { copy } from "../copy.ts";

const DESCRIPTIONS: Readonly<Record<string, string>> = copy.columns;

type Overrides = Record<string, Partial<Col>>;

// Tooltips come from the copy catalog by column key, and an override of the same key still wins
const withDescriptions = (
	titles: (string | Col)[],
	overrides: Overrides,
): Overrides =>
	Object.fromEntries([
		...Object.entries(overrides),
		...titles.flatMap((title) =>
			typeof title === "string" && Object.hasOwn(DESCRIPTIONS, title)
				? [[title, { desc: DESCRIPTIONS[title], ...overrides[title] }]]
				: [],
		),
	]);

export const getCols = (
	titles: (string | Col)[],
	overrides: Overrides = {},
	local: ColTable = {},
): Col[] => getSharedCols(titles, withDescriptions(titles, overrides), local);

export const getCol = (
	title: string,
	overrides?: Partial<Col>,
	local?: ColTable,
): Col =>
	getCols([title], overrides ? { [title]: overrides } : undefined, local)[0]!;

export const hasCol = (key: string, local?: ColTable) =>
	hasSharedCol(key, local);
