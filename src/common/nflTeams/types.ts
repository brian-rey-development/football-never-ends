export type NflHistory = {
	// First season the franchise played, in any league
	founded: number;
	// Seasons are the year the season started, so Super Bowl LX is the 2025 season
	superBowls: number[];
	// NFL or AFL championships before the Super Bowl era
	earlierTitles: number[];
	conferenceTitles: number;
	playoffAppearances: number;
	// Playoff appearances in the five seasons 2021 through 2025
	recentPlayoffs: number;
	lastPlayoffs: number | undefined;
	// Regular season, all time, ties counted as half
	winPct: number;
	// Regular season, all time through 2025, the totals winPct comes from
	record: { won: number; lost: number; tied: number };
	retiredNumbers: { number: number; name: string }[];
	legends: string[];
	formerNames: string[];
};

export type NflTeam = {
	abbrev: string;
	region: string;
	name: string;
	// 0 AFC, 1 NFC
	cid: 0 | 1;
	// 0-3 AFC East, North, South, West, 4-7 NFC East, North, South, West, matching DEFAULT_DIVS
	did: number;
	// Metro population in millions
	pop: number;
	colors: [string, string, string];
	jersey: string;
	stadiumCapacity: number;
	history: NflHistory;
};
