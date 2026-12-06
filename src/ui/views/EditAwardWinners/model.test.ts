import { describe, expect, test } from "vitest";
import type {
	AwardInfoIndividual,
	AwardInfoTeam,
} from "../../../common/types/awards.ts";
import { addWinner, setWinner, type MyPlayer } from "./model.ts";

const player = (pid: number) => ({ pid }) as MyPlayer;

const individual = (winner: AwardInfoIndividual["winner"]) =>
	({
		shortName: "mvp",
		name: "MVP",
		formula: "",
		showStats: "overall",
		winner,
	}) satisfies AwardInfoIndividual;

const team = (winner: AwardInfoTeam["winner"]) =>
	({
		shortName: "allLeague",
		name: "All-League",
		formula: "",
		showStats: "overall",
		numTeams: 2,
		winner,
	}) satisfies AwardInfoTeam;

describe("addWinner", () => {
	test("appends an empty slot to an individual award", () => {
		const award = individual([{ pid: 1, tid: 0 }]);
		const [next] = addWinner([award], { award, teamIndex: undefined });
		expect(next?.winner).toEqual([{ pid: 1, tid: 0 }, {}]);
	});

	test("appends the slot to the chosen team only", () => {
		const award = team([[], []]);
		const [next] = addWinner([award], { award, teamIndex: 1 });
		expect(next?.winner).toHaveLength(2);
		expect(next?.winner[0]).toEqual([]);
		expect(next?.winner[1]).toHaveLength(1);
	});
});

describe("setWinner", () => {
	test("moves a player already winning to the new slot and empties the old one", () => {
		const award = individual([{ pid: 1, tid: 0 }, {}]);
		const [next] = setWinner([award], {
			award,
			teamIndex: undefined,
			p: player(1),
			playerIndex: 1,
			tid: 5,
			pos: undefined,
		});
		expect(next?.winner).toEqual([{}, { pid: 1, tid: 0 }]);
	});

	test("clears a slot when no player is chosen", () => {
		const award = individual([{ pid: 1, tid: 0 }]);
		const [next] = setWinner([award], {
			award,
			teamIndex: undefined,
			p: undefined,
			playerIndex: 0,
			tid: 0,
			pos: undefined,
		});
		expect(next?.winner).toEqual([{}]);
	});

	test("keeps the position of a team slot when its player changes", () => {
		const award = team([[{ pos: "QB" }], []]);
		const [next] = setWinner([award], {
			award,
			teamIndex: 0,
			p: player(7),
			playerIndex: 0,
			tid: 3,
			pos: "QB",
		});
		expect(next?.winner[0]).toEqual([{ pos: "QB", pid: 7, tid: 3 }]);
	});
});
