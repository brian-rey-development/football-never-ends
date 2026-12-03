import { asProspectIn, draftEligibleIn, firstDraftYearIn } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import { currentSeason } from "./enabled.ts";

export const draftEligible = (p: Player, season = currentSeason()) =>
	draftEligibleIn(p, season);

export const firstDraftYear = (p: Player, season = currentSeason()) =>
	firstDraftYearIn(p, season);

export const asProspect = (p: Player): Player =>
	asProspectIn(p, currentSeason());
