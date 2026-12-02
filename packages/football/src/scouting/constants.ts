import { DEFAULT_LEVEL, levelToEffect } from "../budgetLevel.ts";

// How long a team keeps what its scouts reported on a player. After this many seasons the report has aged so much that it is worth less than a hundredth of the precision the team has by then, so dropping it moves an estimate's sd by less than half a percent.
export const AI_REPORT_MEMORY_SEASONS = 15;

// A report from a season that has not come is not one a team can have, so a player holds at most this many seasons of a team's reports
export const isInReportMemory = (reportSeason: number, season: number) =>
	reportSeason <= season && season - reportSeason <= AI_REPORT_MEMORY_SEASONS;

// Reports on one player by one team in one season are numbered from the season times this, so no team files more than this many on a player in a season, and the numbers of one season never reach the next. Every report is kept as a draw in the player's timeline, which is what bounds what a player can cost in memory. A season has about 20 weeks of scouting in the longest schedule of the default sports, and the hundredth report of a season would move an sd by under a tenth of a percent.
export const REPORTS_PER_SEASON_LIMIT = 100;

// sd = 1 / sqrt(sum of precisions), where precision = 1 / sd^2. Every number here is a skill-class precision.
export const SCOUTING_CONSTANTS = {
	// League-wide knowledge about a player nobody has watched, sd 10
	PRIOR_PRECISION: 0.01,

	// Plain budget level precision is max(0, BASE + SLOPE * levelToEffect(level)). Effect runs from -1.1 (level 1) to about 1.06 (level 100). It is small on purpose, scouting reports (see common/scoutingReports.ts) are the main way to learn about a player.
	SCOUTING_BASE: 0.0015,
	SCOUTING_SLOPE: 0.0015,

	// Public knowledge gained per year since the draft class
	PUBLIC_PER_YEAR: 0.0184,

	// Extra precision from seeing a player in practice every day
	OWN_TEAM: 0.2,

	// Combine-style numbers are measured, not judged, so they carry 9x the precision (a third of the sd)
	MEASURABLE_MULTIPLIER: 9,

	// How much of a team's error on a player carries over from one season to the next. A scout's read of a player is sticky but not frozen, so the change between two seasons' estimates is not the true change. The error in each season is RHO * a persistent draw + sqrt(1 - RHO^2) * a draw for that season, which keeps it a standard normal.
	RHO: 0.7,

	// A team's departments each lean one way on the ratings they judge, by a draw with this sd, in rating points. It reaches an estimate only through the team's own evidence, so the more of what a team knows comes from its own scouts the more of the lean it has. A league's departments lean the same way for every player the team judges, so one league can cover far less than the 90% its intervals declare over all leagues. This is the least that keeps the 5th percentile of a league's ovr coverage above 0.80 in every sport, which coverage.sim.test.ts asserts.
	BIAS_SD: 1.5,

	// How much of a department's lean in one season is still there the next
	BIAS_PERSISTENCE: 0.85,

	// Coaches see their own players every day, so what they take from practice has this share of the lean a scout's report has
	OWN_BIAS_FACTOR: 0.25,

	// A report is the readings of three scouts. How far they spread around each other says how much to trust the average, so a report adds REPORT_QUALITY_SCALE / (s2 + AGREEMENT_FLOOR) times its nominal precision, where s2 is the sample variance of a rating. The scale makes the mean of that multiplier 1, which is 1 / (e^f E1(f)) for the floor f, and agreement.test.ts checks it to a millionth.
	AGREEMENT_FLOOR: 0.25,
	REPORT_QUALITY_SCALE: 0.7457758636,

	// Where a report's spread is called Consistent, Mixed or Split, as shares of what chance gives: the lower 40% of spreads are Consistent, the next 40% Mixed and the top 20% Split
	CONSISTENT_SHARE: 0.4,
	MIXED_SHARE: 0.8,

	// Keeps a one in a million tail draw from producing an absurd estimate
	Z_CAP: 3,

	// 90% two-sided interval
	Z_90: 1.645,

	// Step used to estimate how much ovr moves per rating point, large enough to survive ovr being rounded
	SENSITIVITY_STEP: 10,
} as const;

// Plain budget precision, small on purpose
export const getBudgetPrecision = (level: number) =>
	Math.max(
		0,
		SCOUTING_CONSTANTS.SCOUTING_BASE +
			SCOUTING_CONSTANTS.SCOUTING_SLOPE * levelToEffect(level),
	);

// Half width of the 90% interval on a skill rating of a player the user has not scouted. The user's team knows at least what the public does, which is the plain budget at the default level, so a budget below the default does not widen it and only a budget above improves on it.
export const getUnscoutedInterval = (level: number) =>
	SCOUTING_CONSTANTS.Z_90 /
	Math.sqrt(
		SCOUTING_CONSTANTS.PRIOR_PRECISION +
			getBudgetPrecision(Math.max(level, DEFAULT_LEVEL)),
	);
