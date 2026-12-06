import { PHASE } from "../../../common/constants.ts";
import { range } from "../../../common/utils.ts";
import { useLocal } from "../../util/local.ts";
import { signingsLabel } from "./model.ts";

export type SeasonOption = { key: number | "current"; label: string };

const SMALL_SEASON = 10;
const TWO_DIGITS = 100;

export const seasonLabel = (season: number) =>
	Math.abs(season) < SMALL_SEASON
		? `${season}-${season + 1}`
		: `${season}-${String((season + 1) % TWO_DIGITS).padStart(2, "0")}`;

// A free agency runs from the playoffs of one season into the next, so it is named by both years, newest first, with the market still open on top
export const useFreeAgencySeasons = (): SeasonOption[] => {
	const { phase, season, startingSeason } = useLocal([
		"phase",
		"season",
		"startingSeason",
	]);
	const last = phase >= PHASE.PLAYOFFS ? season - 1 : season - 2;
	const past = range(startingSeason - 1, last + 1).map((key) => ({
		key,
		label: seasonLabel(key),
	}));
	return [{ key: "current", label: signingsLabel(phase) }, ...past.reverse()];
};
