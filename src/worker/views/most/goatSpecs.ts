import { formatPlayerAwardName } from "../../../common/awards.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { Player } from "../../../common/types/player.ts";
import { omit } from "../../../common/utils.ts";
import g from "../../util/g.ts";
import goatFormula from "../../util/goatFormula.ts";
import { col } from "./shared.ts";
import type { SpecBuilder } from "./types.ts";

const getOldAwards = () => {
	const oldAwards: Record<string, string> = {};
	for (const [key, value] of Object.entries(goatFormula.OLD_AWARD_VARIABLES)) {
		oldAwards[key] = value.name;
	}
	return oldAwards;
};

type Award = GameAttributesLeague["awards"][number];

const addAwardNames = (customAwards: Record<string, string>, award: Award) => {
	// Individual award, or a team award for any team
	customAwards[award.shortName] = award.name;

	// Team award - specific team
	for (let rank = 1; rank <= (award.numTeams ?? 0); rank++) {
		customAwards[`${award.shortName}${rank}`] = formatPlayerAwardName({
			...award,
			rank,
		});
	}
};

const getOldAndCustomAwards = () => {
	const oldAwards = getOldAwards();
	const customAwards: Record<string, string> = {};
	for (const award of g.get("awards")) {
		addAwardNames(customAwards, award);
	}

	return { customAwards, oldAwards };
};

const careerValue = (p: Player) => {
	let value = 0;
	try {
		value = goatFormula.evaluate(p, undefined, {
			type: "career",
		});
	} catch {}

	return {
		value,
	};
};

export const goat: SpecBuilder = () => ({
	title: "GOAT Lab",
	description:
		"Define your own formula to rank the greatest players of all time.",
	extraCols: [col(["most", "value"], "GOAT")],
	extraProps: {
		...getOldAndCustomAwards(),
		formula: g.get("goatFormula") ?? goatFormula.DEFAULT_FORMULA,
		simpleAwards: goatFormula.SIMPLE_AWARD_VARIABLES,
		stats: goatFormula.STAT_VARIABLES,
	},
	getValue: careerValue,
});

const seasonEntry = (p: Player, season: number) => {
	const value = goatFormula.evaluate(p, undefined, {
		type: "season",
		season,
	});
	return {
		value,
		extra: {
			// If this is set, it will specify the season to use for the "Best Season" section, rather than picking the best season by the normal metric. Useful if you want to display a list of seasons (like goat_season)
			bestSeasonOverride: season,
		},
	};
};

const seasonValues = (p: Player) => {
	const seasons = Array.from(
		new Set(p.stats.filter((row) => !row.playoffs).map((row) => row.season)),
	);

	return seasons.flatMap((season) => {
		try {
			return seasonEntry(p, season);
		} catch {}

		return [];
	});
};

export const goatSeason: SpecBuilder = () => ({
	title: "GOAT Season",
	description:
		"Define your own formula to rank the greatest seasons of all time.",
	extraCols: [
		col(["most", "value"], "GOAT"),
		col(["most", "extra", "bestSeasonOverride"], "Season"),
	],
	extraProps: {
		...getOldAndCustomAwards(),
		formula: g.get("goatSeasonFormula") ?? goatFormula.DEFAULT_FORMULA_SEASON,
		simpleAwards: omit(goatFormula.SIMPLE_AWARD_VARIABLES, ["numSeasons"]),
		stats: goatFormula.STAT_VARIABLES,
	},
	getValue: seasonValues,
});
