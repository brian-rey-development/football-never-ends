import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import getTeamInfos from "../../common/getTeamInfos.ts";
import type { ExpansionDraftSetupTeam } from "../../common/types/gameAttributes.ts";
import { idb } from "../db/idb.ts";
import getUnusedAbbrevs from "../../common/getUnusedAbbrevs.ts";
import { DEFAULT_JERSEY } from "../../common/constants.ts";
import { orderBy } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { newLeagueGodModeLimits } from "../util/newLeagueGodModeLimits.ts";
import { defineView } from "../util/defineView.ts";

export default defineView({
	id: "expansionDraft",
	load: async () => {
		const expansionDraft = g.get("expansionDraft");
		if (expansionDraft.phase === "protection") {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				redirectUrl: helpers.leagueUrl(["protect_players"]),
			};
			return returnValue;
		} else if (expansionDraft.phase === "draft") {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				redirectUrl: helpers.leagueUrl(["draft"]),
			};
			return returnValue;
		}

		const currentTeams = g.get("teamInfoCache");
		const allAbbrevs = getUnusedAbbrevs(currentTeams);

		const divs = g.get("divs");
		const div = last(divs);
		const param = allAbbrevs.map((abbrev) => ({
			tid: -1,
			cid: div.cid,
			did: div.did,
			abbrev,
		}));

		const builtInTeams: ExpansionDraftSetupTeam[] = getTeamInfos(param).map(
			(t) => ({
				abbrev: t.abbrev,
				region: t.region,
				name: t.name,
				imgURL: t.imgURL,
				imgURLSmall: t.imgURLSmall,
				colors: t.colors,
				jersey: t.jersey,
				pop: String(t.pop),
				stadiumCapacity: String(g.get("defaultStadiumCapacity")),
				did: String(t.did),
				takeControl: false,
			}),
		);

		const allTeams = await idb.cache.teams.getAll();
		const activeTeamDids = allTeams
			.filter((t) => !t.disabled)
			.map((t) => t.did);

		const disabledTeams = allTeams.filter((t) => t.disabled);
		for (const t of disabledTeams) {
			builtInTeams.push({
				abbrev: t.abbrev,
				region: t.region,
				name: t.name,
				imgURL: t.imgURL,
				imgURLSmall: t.imgURLSmall,
				colors: t.colors,
				jersey: t.jersey ?? DEFAULT_JERSEY,
				pop: String(t.pop ?? 1),
				stadiumCapacity: String(
					t.stadiumCapacity !== undefined
						? t.stadiumCapacity
						: g.get("defaultStadiumCapacity"),
				),
				did: String(t.did),
				takeControl: false,
				tid: t.tid,
			});
		}

		const initialTeams = expansionDraft.teams ?? [];
		const initialNumPerTeam =
			expansionDraft.numPerTeam ??
			String(
				helpers.getExpansionDraftMinimumPlayersPerActiveTeam(
					initialTeams.length,
					g.get("minRosterSize"),
					g.get("numActiveTeams"),
				),
			);

		const godModeLimits = newLeagueGodModeLimits();

		const defaultNumProtectedPlayers = g.get("minRosterSize");

		return {
			activeTeamDids,
			builtInTeams: orderBy(builtInTeams, ["region", "name", "tid"]),
			confs: g.get("confs"),
			defaultNumProtectedPlayers,
			divs: g.get("divs"),
			godModeLimits,
			initialTeams,
			initialNumPerTeam,
			initialNumProtectedPlayers:
				expansionDraft.numProtectedPlayers ??
				String(defaultNumProtectedPlayers),
			minRosterSize: g.get("minRosterSize"),
			numActiveTeams: g.get("numActiveTeams"),
		};
	},
});
