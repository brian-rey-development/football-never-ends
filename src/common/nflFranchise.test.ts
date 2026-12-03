import { describe, expect, test } from "vitest";
import { realSeasonsOf, withSimulatedSeasons } from "./nflFranchise.ts";
import { NFL_TEAMS } from "./nflTeams.ts";

const ROUNDS = 4;
const kc = NFL_TEAMS.find((t) => t.abbrev === "KC")!.history;

const season = (year: number, won: number, playoffRoundsWon: number) => ({
	season: year,
	won,
	lost: 17 - won,
	tied: 0,
	playoffRoundsWon,
	numPlayoffRounds: ROUNDS,
});

describe("withSimulatedSeasons", () => {
	test("a title in the league joins the real trophy case", () => {
		const merged = withSimulatedSeasons(kc, [season(2026, 14, ROUNDS)]);
		expect(merged.superBowls).toEqual([...kc.superBowls, 2026]);
		expect(merged.conferenceTitles).toBe(kc.conferenceTitles + 1);
		expect(merged.playoffAppearances).toBe(kc.playoffAppearances + 1);
		expect(merged.lastPlayoffs).toBe(2026);
		expect(merged.record.won).toBe(kc.record.won + 14);
	});

	test("a missed season only moves the record", () => {
		const merged = withSimulatedSeasons(kc, [season(2026, 3, -1)]);
		expect(merged.superBowls).toEqual(kc.superBowls);
		expect(merged.lastPlayoffs).toBe(kc.lastPlayoffs);
		expect(merged.winPct).toBeLessThan(kc.winPct);
	});

	test("seasons the real data already covers and unplayed seasons count once", () => {
		const replayed = { ...season(2020, 17, ROUNDS) };
		const unplayed = { ...season(2027, 0, -1), lost: 0 };
		expect(withSimulatedSeasons(kc, [replayed, unplayed])).toEqual(kc);
	});
});

describe("realSeasonsOf", () => {
	test("every franchise has its seasons through 2025 and one champion a year", () => {
		const champions = NFL_TEAMS.flatMap((t) =>
			realSeasonsOf(t.abbrev).filter((s) => s.playoffRoundsWon === ROUNDS),
		);
		const years = champions.map((s) => s.season);
		expect(new Set(years).size).toBe(years.length);
		expect(Math.max(...years)).toBe(2025);
	});
});
