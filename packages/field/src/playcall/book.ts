import type { DCalls, Playbook, TeamConfig } from "../types.ts";
import { CONCEPTS, PRESSURES } from "../data/concepts.ts";
import { DCALLS, PLAYBOOK } from "../data/playbook.ts";
import {
	CORE_CALLS,
	CORE_PLAYS,
	DEF_SCHEMES,
	OFF_SCHEMES,
} from "../data/schemes.ts";

export const ALL_PLAYS: Playbook = PLAYBOOK.concat(CONCEPTS);
export const ALL_DCALLS: DCalls = DCALLS.concat(PRESSURES);

export function offenseBook(team: Pick<TeamConfig, "scheme">): Playbook {
	const scheme = team.scheme;
	if (!scheme) {
		return PLAYBOOK;
	}
	const ids = new Set([
		...CORE_PLAYS,
		...OFF_SCHEMES[scheme.off].plays,
		...(scheme.favorites ?? []),
	]);
	return ALL_PLAYS.filter((p) => ids.has(p.id));
}

export function defenseBook(team: Pick<TeamConfig, "scheme">): DCalls {
	const scheme = team.scheme;
	if (!scheme) {
		return DCALLS;
	}
	const ids = new Set([...CORE_CALLS, ...DEF_SCHEMES[scheme.def].extras]);
	return ALL_DCALLS.filter((c) => ids.has(c.id));
}
