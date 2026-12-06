import { expect, test } from "vitest";
import { getExportedPlayerContract } from "./model.ts";

const player = (extra: object = {}) => ({
	ratings: [{ season: 2024 }, { season: 2025 }],
	tid: 3,
	...extra,
});

test("the latest season of a player export uses his contract demand", () => {
	const demand = { amount: 4500, exp: 2028 };
	expect(
		getExportedPlayerContract(player({ contractDemand: demand }), 2025),
	).toEqual(demand);
});

test("a player with no contract data has no default", () => {
	expect(getExportedPlayerContract(player(), 2024)).toBeUndefined();
});
