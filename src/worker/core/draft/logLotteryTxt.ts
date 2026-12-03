import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";

type LotteryTextType = "chance" | "moveddown" | "movedup" | "normal";

const SUFFIX_BUILDERS: Record<
	LotteryTextType,
	(number: number, season: number) => string
> = {
	chance: (number, season) =>
		` have a ${number.toFixed(2)}% chance of getting the top overall pick of the ${season} draft.`,
	movedup: (number, season) =>
		` moved up in the lottery and will select ${helpers.ordinal(number)} overall in the ${season} draft.`,
	moveddown: (number, season) =>
		` moved down in the lottery and will select ${helpers.ordinal(number)} overall in the ${season} draft.`,
	normal: (number, season) =>
		` will select ${helpers.ordinal(number)} overall in the ${season} draft.`,
};

const logLotteryTxt = (tid: number, type: LotteryTextType, number: number) => {
	const url = helpers.leagueUrl([
		"roster",
		`${helpers.getAbbrev(tid)}_${tid}`,
		g.get("season"),
	]);
	const name = g.get("teamInfoCache")[tid]?.name;

	return `The <a href="${url}">${name}</a>${SUFFIX_BUILDERS[type](number, g.get("season"))}`;
};

export default logLotteryTxt;
