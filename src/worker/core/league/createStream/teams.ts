import { applyRealTeamInfo } from "../../../../common/applyRealTeamInfo.ts";
import type { RealTeamInfo } from "../../../../common/schemas.ts";
import { buildTeamSeasonsAndStats } from "./teamSeasons.ts";
import type { TeamInfo } from "./types.ts";
import generate from "../../team/generate.ts";

const numberValuesOf = <Key extends string>(
	objs: Record<Key, unknown>[],
	key: Key,
	objectName: string,
) =>
	new Set(
		objs.map((obj) => {
			const value = obj[key];
			if (typeof value !== "number") {
				throw new Error(`Missing or invalid ${key} for ${objectName}`);
			}
			return value;
		}),
	);

/** Checks that a list of objects has a number key from 0 up with no gaps, like the tids of the teams. */
export const confirmSequential = <Key extends string>(
	objs: Record<Key, unknown>[],
	key: Key,
	objectName: string,
) => {
	const values = numberValuesOf(objs, key, objectName);

	for (let i = 0; i < values.size; i++) {
		if (!values.has(i)) {
			throw new Error(
				`${key} values must be sequential with no gaps starting from 0, but no ${objectName} has a value of ${i}`,
			);
		}
	}
};

const applyRealTeamInfos = (
	teamInfos: TeamInfo[],
	realTeamInfo: RealTeamInfo | undefined,
	season: number,
) => {
	if (!realTeamInfo) {
		return;
	}
	for (const t of teamInfos) {
		applyRealTeamInfo(t, realTeamInfo, season);

		// This is especially needed for new real players leagues started after the regular season. Arguably makes sense to always do, for consistency, since applyRealTeamInfo will override the current logos anyway, might as well do the historical ones too. But let's be careful.
		for (const teamSeason of t.seasons ?? []) {
			applyRealTeamInfo(teamSeason, realTeamInfo, teamSeason.season, {
				srIDOverride: teamSeason.srID ?? t.srID,
			});
		}
	}
};

/** Turns the teams of a league file or the new league screen into team rows, with their seasons and stats. */
export const processTeamInfos = ({
	gameAttributes,
	realTeamInfo,
	teamInfos,
}: {
	gameAttributes: { season: number };
	realTeamInfo: RealTeamInfo | undefined;
	teamInfos: TeamInfo[];
}) => {
	applyRealTeamInfos(teamInfos, realTeamInfo, gameAttributes.season);
	const teams = teamInfos.map((t) => generate(t));
	return { teams, ...buildTeamSeasonsAndStats(teams, teamInfos) };
};
