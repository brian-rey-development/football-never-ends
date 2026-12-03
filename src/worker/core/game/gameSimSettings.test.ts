import { afterEach, describe, expect, test, vi } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import { gameSimSettings } from "./gameSimSettings.ts";

const LEAGUE = {
	phase: PHASE.REGULAR_SEASON,
	numPeriods: 4,
	quarterLength: 15,
	overtimeLength: 10,
	overtimeLengthPlayoffs: 15,
	footballOvertime: "exceptFg",
	footballOvertimePlayoffs: "bothPossess",
	maxOvertimes: 1,
	maxOvertimesPlayoffs: 3,
	shootoutRounds: 5,
	shootoutRoundsPlayoffs: 0,
};

type League = Record<string, unknown>;

const withLeague = (league: League) => {
	vi.spyOn(g, "get").mockImplementation(
		(key: string) => ({ ...LEAGUE, ...league })[key] as never,
	);
	return gameSimSettings();
};

const overtimeOf = (league: League) => {
	const { overtimeLength, overtimeType, maxOvertimes, shootoutRounds } =
		withLeague(league);
	return { overtimeLength, overtimeType, maxOvertimes, shootoutRounds };
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe("gameSimSettings", () => {
	test.each([
		{
			name: "the regular season reads the season rules",
			league: {},
			expected: {
				overtimeLength: 10,
				overtimeType: "exceptFg",
				maxOvertimes: 1,
				shootoutRounds: 5,
			},
		},
		{
			name: "the playoffs read the playoff rules",
			league: { phase: PHASE.PLAYOFFS },
			expected: {
				overtimeLength: 15,
				overtimeType: "bothPossess",
				maxOvertimes: 3,
				shootoutRounds: 0,
			},
		},
		{
			name: "no overtime limit in the season means overtime until someone wins",
			league: { maxOvertimes: null },
			expected: {
				overtimeLength: 10,
				overtimeType: "exceptFg",
				maxOvertimes: Infinity,
				shootoutRounds: 5,
			},
		},
		{
			name: "no overtime limit in the playoffs means overtime until someone wins",
			league: { phase: PHASE.PLAYOFFS, maxOvertimesPlayoffs: null },
			expected: {
				overtimeLength: 15,
				overtimeType: "bothPossess",
				maxOvertimes: Infinity,
				shootoutRounds: 0,
			},
		},
		{
			name: "playoffs without their own overtime length use the season's",
			league: { phase: PHASE.PLAYOFFS, overtimeLengthPlayoffs: undefined },
			expected: {
				overtimeLength: 10,
				overtimeType: "bothPossess",
				maxOvertimes: 3,
				shootoutRounds: 0,
			},
		},
	])("$name", ({ league, expected }) => {
		expect(overtimeOf(league)).toEqual(expected);
	});

	test("passes the league's period and tuning settings through", () => {
		const settings = withLeague({ numPeriods: 2, passFactor: 1.5 });
		expect(settings.numPeriods).toBe(2);
		expect(settings.passFactor).toBe(1.5);
	});
});
