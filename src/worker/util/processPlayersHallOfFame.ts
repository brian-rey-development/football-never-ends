import { maxBy } from "../../common/utils.ts";

// Stats to request along with any others, because processPlayersHallOfFame uses them (gpF for baseball)
export const extraStats = [] as const;

// Career summary stats shown in tables of players from different eras
export const CAREER_SUMMARY_STATS = ["gp", "keyStats", "av"] as const;

// Would be better as part of player.formatAll
export const processPlayersHallOfFame = <
	T extends {
		careerStats?: unknown;
		ratings: { ovr?: number; pos?: string; season?: number }[];
		stats: { tid?: number; gp?: number; av?: number; season?: number }[];

		// For most.ts
		most?: {
			extra?: {
				bestSeasonOverride?: number | undefined;
			};
		};
	},
>(
	players: T[],
): (T & {
	bestStats: T["stats"][number] | T["careerStats"];
	bestPos: string;
	legacyTid: number;
	peakOvr: number;
})[] => {
	return players.map((p) => {
		let peakOvr = 0;
		if (Array.isArray(p.ratings)) {
			for (const pr of p.ratings) {
				if (pr.ovr !== undefined && pr.ovr > peakOvr) {
					peakOvr = pr.ovr;
				}
			}
		}
		const bestSeasonOverride = p.most?.extra?.bestSeasonOverride;

		// Filter out TOT, DOES_NOT_EXIST, and any other weird seasons
		const filteredStats = p.stats.filter(
			(row) => row.tid !== undefined && row.tid >= 0,
		);

		const hasSeasonWithGamesPlayed = filteredStats.some(
			(ps) => ps.gp !== undefined && ps.gp > 0,
		);

		const posBySeason: Record<number, string> = {};

		for (const row of p.ratings) {
			if (row.pos !== undefined && row.season !== undefined) {
				posBySeason[row.season] = row.pos;
			}
		}

		let bestEWA = -Infinity;
		let bestStats;
		let bestPos: string | undefined;
		const posByEWA: Record<string, number> = {};
		const teamSums: Record<number, number> = {};
		for (const ps of filteredStats) {
			// The filter above keeps only rows with a tid
			const tid = ps.tid!;
			// A missing value stays NaN so it poisons the sums the way an undefined stat always did
			const ewa = ps.av ?? Number.NaN;
			const season = ps.season!;
			if (bestSeasonOverride !== undefined) {
				if (ps.season === bestSeasonOverride) {
					bestStats = ps;
					bestPos = posBySeason[season];
				}
			} else {
				if (ewa > bestEWA) {
					if (!hasSeasonWithGamesPlayed || (ps.gp !== undefined && ps.gp > 0)) {
						bestStats = ps;
						bestEWA = ewa;
					}
				}

				const pos = posBySeason[season];
				if (pos !== undefined) {
					posByEWA[pos] = (posByEWA[pos] ?? 0) + ewa;
				}
			}
			teamSums[tid] = (teamSums[tid] ?? 0) + ewa;
		}

		bestStats ??= p.careerStats;
		bestPos ??=
			maxBy(Object.entries(posByEWA), ([, ewa]) => ewa)?.[0] ??
			p.ratings.at(-1)?.pos;

		const legacyTid = Number.parseInt(
			Object.keys(teamSums).reduce(
				(teamA, teamB) =>
					teamSums[Number(teamA)]! > teamSums[Number(teamB)]! ? teamA : teamB,
				"-1",
			),
		);

		return {
			...p,
			bestPos: bestPos ?? "?",
			bestStats,
			peakOvr,
			legacyTid,
		};
	});
};
