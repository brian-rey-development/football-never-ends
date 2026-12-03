import { cleanGmName, hasGmName, newFaceSeed } from "../../../common/userGm.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { drawExecutiveName, executiveNameKey } from "../executive/index.ts";
import g from "../../util/g.ts";
import { loadNames } from "../../util/loadNames.ts";
import { idb } from "../../db/idb.ts";
import setGameAttributes from "./setGameAttributes.ts";

type Gender = GameAttributesLeague["gmGender"];

const takenNames = async () =>
	new Set(
		(await idb.cache.executives.getAll()).map((gm) =>
			executiveNameKey(gm.firstName, gm.lastName),
		),
	);

const drawName = async (gender: Gender, taken: ReadonlySet<string>) =>
	drawExecutiveName(Math.random, await loadNames({ gender }), taken);

// For the new league form, before any league and its GMs exist
export const randomGmName = (gender: Gender) => drawName(gender, new Set());

const missingName = () => !hasGmName(g.get("gmFirstName"), g.get("gmLastName"));

const missingParts = async () => ({
	name: missingName()
		? await drawName(g.get("gmGender"), await takenNames())
		: undefined,
	gmFaceSeed: g.get("gmFaceSeed") > 0 ? undefined : newFaceSeed(),
});

// Leagues created before the user had a GM, or with the name left blank, get one drawn on load
export const ensureUserGm = async () => {
	const { name, gmFaceSeed } = await missingParts();
	const patch = {
		...(name ? { gmFirstName: name.firstName, gmLastName: name.lastName } : {}),
		...(gmFaceSeed === undefined ? {} : { gmFaceSeed }),
	};
	if (Object.keys(patch).length > 0) {
		await setGameAttributes(patch);
	}
};

const userGmName = () =>
	`${cleanGmName(g.get("gmFirstName"))} ${cleanGmName(g.get("gmLastName"))}`;

export const userGmProfile = () => ({
	firstName: cleanGmName(g.get("gmFirstName")),
	lastName: cleanGmName(g.get("gmLastName")),
	gender: g.get("gmGender"),
	faceSeed: g.get("gmFaceSeed"),
});

// The team the user ran that season, so old coverage keeps crediting the GM who made the move
const isUserTeam = (tid: number, season: number) =>
	!g.get("spectator") &&
	(season === g.get("season")
		? g.get("userTids").includes(tid)
		: g.get("userTid", season) === tid);

// Wire teams carry the name of the GM the coverage can credit, which today is only the user's own
export const withUserGm = <T extends object>(
	teams: T[],
	season: number,
): (T & { gm?: string })[] => {
	const name = userGmName();
	return teams.map((t, tid) =>
		isUserTeam(tid, season) ? { ...t, gm: name } : t,
	);
};
