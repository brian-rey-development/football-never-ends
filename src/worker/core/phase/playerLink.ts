import helpers from "../../util/helpers.ts";
import type { Player } from "../../../common/types/player.ts";

export const playerLink = (p: Player) =>
	`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>`;
