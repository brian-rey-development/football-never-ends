import { describe, expect, test } from "vitest";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { sideText, withToggle } from "./model.ts";

const empty = (tid: number) => ({
	tid,
	pids: [],
	pidsExcluded: [],
	dpids: [],
	dpidsExcluded: [],
});

describe("trade model", () => {
	test("toggling adds an asset to one side, and toggling again takes it back out", () => {
		const teams: TradeTeams = [empty(0), empty(1)];
		const added = withToggle(teams, "other", "pids", 7);
		expect(added[1].pids).toEqual([7]);
		expect(added[0]).toBe(teams[0]);
		expect(withToggle(added, "other", "pids", 7)[1].pids).toEqual([]);
	});

	test("describes each side of a deal", () => {
		expect(sideText(2, 1)).toBe("2 players and 1 pick");
		expect(sideText(0, 3)).toBe("3 picks");
		expect(sideText(0, 0)).toBe("nothing");
	});
});
