import type { PlayerRatings } from "@fne/football";
import type { NonEmptyArray } from "@fne/kernel";

export type CollegeFamily =
	| "airRaid"
	| "spread"
	| "proStyle"
	| "powerRun"
	| "option";

export type CollegePositionGroup =
	| "QB"
	| "skill"
	| "OL"
	| "DL"
	| "LB"
	| "DB"
	| "ST";

// The staff of a program. It sets the offense, what each position group develops into, and which positions it recruits hardest.
export type CollegeRegime = {
	coach: string;
	startSeason: number;
	family: CollegeFamily;
	devLevels: Record<CollegePositionGroup, number>;
	emphasis: Record<CollegePositionGroup, number>;
};

export type CollegeTeam = {
	ctid: number;
	name: string;
	abbrev: string;
	conference: string;
	division: string;
	state: string;
	// 0 to 100, the pull in recruiting
	prestige: number;
	// On the scale of player.develop
	coachingLevel: number;
	regime: CollegeRegime;
	// One line for each season the program played, oldest first
	history: CollegeTeamSeason[];
};

export type CollegeTeamSeason = {
	season: number;
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	// Place in the final ranking of every program
	rank: number;
	// 0 to 100, where the season put the program among all programs, on the scale of prestige
	level: number;
	title?: "conference" | "national";
	// Set for a conference champion, which a national title would otherwise hide. Seasons closed before this existed lack it.
	conferenceTitle?: true;
	coach: string;
};

export type CollegeStanding = {
	ctid: number;
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	pf: number;
	pa: number;
};

export type CollegeRanking = {
	week: number;
	teams: { ctid: number; rating: number }[];
};

export type CollegePostGame = {
	week: number;
	home: number;
	away: number;
	neutral: boolean;
	label: string;
	score?: [number, number];
};

export type CollegePostseason = {
	titleGames: CollegePostGame[];
	bowls: CollegePostGame[];
	playoff: { seeds: number[]; rounds: CollegePostGame[][] };
	champion?: number;
};

// A name beside the pid, so a page can show a player whose row is gone
export type CollegeHonor = {
	pid: number;
	name: string;
	pos: string;
	ctid: number;
	value: number;
};

export type CollegeAward = CollegeHonor & { type: string; conference?: string };

export type CollegeLeader = { category: string; players: CollegeHonor[] };

export type CollegeSeason = {
	season: number;
	// Steps finished in the offseason that follows this season, so a reload resumes where it stopped
	offseasonStep: number;
	// The next free college pid when the step finished. A player who left has no row to show that his pid was used, and a pid is never given twice.
	nextPid: number;
	// Only on the document with season 0, which stands for the world. The first season the world was built to play, so a build cut short can be told from a world left behind.
	builtFor?: number;
	// The last week whose results the user has seen. Later weeks are never stored.
	revealedWeek?: number;
	// Season rows, injuries and awards were written to the players
	closed?: boolean;
	standings?: CollegeStanding[];
	rankings?: CollegeRanking[];
	postseason?: CollegePostseason;
	awards?: CollegeAward[];
	leaders?: CollegeLeader[];
	// Names by pid of the players who left after this season, whose rows left with them. Only the latest finished season keeps them.
	departed?: Record<number, string>;
};

export type CollegeWeekInjury = {
	pid: number;
	type: string;
	gamesRemaining: number;
	ratingLoss?: Record<"spd" | "endu" | "thp", number>;
};

// One played week of a college season as typed arrays, so 65 games and thousands of stat lines stay small in IndexedDB. Game columns hold one entry per game, and gameLines says how many of the line rows belong to each game, in game order. Line columns hold one entry per stat line, and lineSize says how many values that line owns. Value columns hold one entry per (line, stat) in line order. A stat key lives in valueValue as a 32 bit float, unless keyWide marks it, because stats like expected points and minutes are not exact in 32 bits and then live in valueWide as 64 bit floats.
export type CollegeWeek = {
	season: number;
	week: number;
	version: 1;
	home: Uint8Array;
	away: Uint8Array;
	homePts: Uint8Array;
	awayPts: Uint8Array;
	// Bit 0 conference, bit 1 neutral is set, bit 2 neutral value, bit 3 label is set
	flags: Uint8Array;
	labels: string[];
	label: Uint8Array;
	keys: string[];
	keyWide: Uint8Array;
	gameLines: Uint16Array;
	linePid: Int32Array;
	lineCtid: Uint8Array;
	lineSize: Uint16Array;
	valueKey: Uint8Array;
	valueValue: Float32Array;
	valueWide: Float64Array;
	injuredPid: Int32Array;
	injuredGame: Uint16Array;
	injuries: (CollegeWeekInjury & { week: number })[];
	active: CollegeWeekInjury[];
};

// One row for each college player in a season, as parallel columns. `pos` is an index into the football POSITIONS and is where he lines up, which differs from his own position when he fills a gap.
export type CollegeRoster = {
	season: number;
	pid: Int32Array;
	ctid: Uint8Array;
	pos: Uint8Array;
	depth: Uint8Array;
	classYear: Uint8Array;
	redshirt: Uint8Array;
};

export type CollegeSeasonInjury = {
	week: number;
	type: string;
	games: number;
	ovrDrop?: number;
	potDrop?: number;
};

export type CollegeSeasonRow = {
	season: number;
	ctid: number;
	gp: number;
	gs: number;
	stats: Record<string, number>;
	age: number;
	// Mean strength of the opponents the program played, in points against an average program
	sos: number;
	// The player's part of his team's work at his position, 0 to 1
	share: number;
	// The production score of the season, scaled by the schedule it was earned against
	adjusted: number;
	// That score against what players of his overall produce at his position, in standard deviations. Zero for a player who did too little of his team's work to be judged, and absent on rows written before it existed.
	surprise?: number;
	injuries: CollegeSeasonInjury[];
};

export type CollegeCareer = {
	ctid: number;
	intakeSeason: number;
	seasonsPlayed: number;
	redshirted: boolean;
	stars: 2 | 3 | 4 | 5;
	// `season` is the first season he plays at the new program
	transfers: { season: number; fromCtid: number; toCtid: number }[];
	seasons: CollegeSeasonRow[];
	awards: { season: number; type: string }[];
	// He left college after this season and waits, hidden from the college world, for the pro league to take him into its draft pool or as an undrafted free agent
	left?: { season: number; as: "pool" | "undrafted" };
};

// What the college rules read of a player. The league's player row has more and satisfies it, so the engine takes rows as they are stored and never builds its own.
export type CollegePlayer = {
	pid: number;
	// Only on players from custom league files
	pos?: string;
	born: { year: number; loc: string };
	ratings: NonEmptyArray<PlayerRatings>;
	collegeCareer?: CollegeCareer;
	// Set when the user watches the player
	watch?: number;
	scoutingReports?: readonly unknown[];
};
