import { registerLogo } from "./teams/badge.ts";
import { lookOf } from "./teams/look.ts";
import type { TeamIdentity } from "./teams/teams.ts";

export type ViewTeam = {
	abbr: string;
	city: string;
	name: string;
	colors: readonly string[];
	logoUrl?: string;
};

const FACEMASK = "#c9ced6";
const HOME_PANTS = "#d5d9de";

const identityOf = ({ abbr, city, name, colors }: ViewTeam): TeamIdentity => {
	const [p = "#1d3a6e", s = FACEMASK] = colors;
	return {
		// Materials are cached by this id, so it carries the colors
		id: `${abbr}:${p}:${s}`,
		abbr,
		city: city.toUpperCase(),
		name: name.toUpperCase(),
		st: {},
		p,
		s,
		helmet: p,
		hs: s,
		he: s,
		mask: FACEMASK,
		hp: HOME_PANTS,
		dc: ["#ffffff", s],
		decal: "both",
	};
};

// Asked for with CORS, so a logo from a site that refuses it is left out instead of tainting the textures
const loadLogo = (url: string) =>
	new Promise<HTMLImageElement | undefined>((resolve) => {
		const image = new Image();
		image.crossOrigin = "anonymous";
		image.addEventListener("load", () => resolve(image));
		image.addEventListener("error", () => resolve(undefined));
		image.src = url;
	});

const prepare = async (team: ViewTeam) => {
	const identity = identityOf(team);
	const logo = team.logoUrl ? await loadLogo(team.logoUrl) : undefined;
	if (logo) {
		registerLogo(identity.id, logo);
	}
	return identity;
};

// The home team in its color, the visitors in white
export const dressTeams = async ([home, away]: readonly [
	ViewTeam,
	ViewTeam,
]) => {
	const [first, second] = await Promise.all([prepare(home), prepare(away)]);
	return {
		home: first,
		looks: [lookOf(first, 0), lookOf(second, 1)] as const,
		away: second,
	};
};
