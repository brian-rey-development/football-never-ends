import { contractCols } from "./cols/contract.ts";
import { generalCols } from "./cols/general.ts";
import { playerCols } from "./cols/player.ts";
import { ratingCols } from "./cols/ratings.ts";
import { advancedStatCols } from "./cols/stats/advanced.ts";
import { defenseStatCols } from "./cols/stats/defense.ts";
import { generalStatCols } from "./cols/stats/general.ts";
import { kickingStatCols } from "./cols/stats/kicking.ts";
import { passingStatCols } from "./cols/stats/passing.ts";
import { rushRecStatCols } from "./cols/stats/rushRec.ts";
import { teamStatCols } from "./cols/stats/team.ts";
import { teamCols } from "./cols/team.ts";
import type { ColTable } from "./cols/types.ts";
import type { Col } from "./types/table.ts";

const sharedCols: ColTable = {
	...generalCols,
	...contractCols,
	...playerCols,
	...teamCols,
	...ratingCols,
	...generalStatCols,
	...passingStatCols,
	...rushRecStatCols,
	...defenseStatCols,
	...kickingStatCols,
	...teamStatCols,
	...advancedStatCols,
};

const ownDefinition = (table: ColTable, key: string) =>
	Object.hasOwn(table, key) ? table[key] : undefined;

// A screen passes its own columns as local, which win over the shared ones
const definitionOf = (key: string, local: ColTable) =>
	ownDefinition(local, key) ?? ownDefinition(sharedCols, key);

export const hasCol = (key: string, local: ColTable = {}) =>
	definitionOf(key, local) !== undefined;

export const getCols = (
	titles: (string | Col)[],
	overrides: Record<string, Partial<Col>> = {},
	local: ColTable = {},
): Col[] =>
	titles.map((title) => {
		if (typeof title !== "string") {
			return title;
		}

		const def = definitionOf(title, local);
		if (!def) {
			throw new Error(`Unknown column: "${title}"`);
		}
		return { ...def, title: def.title ?? title, ...overrides[title] };
	});
