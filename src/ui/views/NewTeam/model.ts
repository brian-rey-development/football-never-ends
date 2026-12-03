import { scoutedRating } from "../../../common/scoutedRatings.ts";
import { PHASE } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type NewTeamView = View<"newTeam">;
export type Candidate = NewTeamView["teams"][number];
export type TopPlayer = Candidate["players"][number];

export type Situation = {
	gameOver: boolean;
	godMode: boolean;
	phase: number;
	userTid: number;
};

export const sentenceCase = (text: string) =>
	text.charAt(0) + text.slice(1).toLowerCase();

export const blockedReason = (view: NewTeamView, s: Situation) => {
	if (
		!view.expansion &&
		!s.gameOver &&
		!s.godMode &&
		!view.otherTeamsWantToHire
	) {
		return copy.newTeam.blocked.notAllowed;
	}
	return s.phase === PHASE.RESIGN_PLAYERS
		? copy.newTeam.blocked.resigning
		: undefined;
};

const expansionText = (view: NewTeamView, s: Situation) => {
	if (view.disabled) {
		return copy.newTeam.situation.expansionGone;
	}
	return s.gameOver
		? copy.newTeam.situation.expansionFired
		: copy.newTeam.situation.expansionStay;
};

export const situationText = (view: NewTeamView, s: Situation) => {
	if (view.expansion) {
		return expansionText(view, s);
	}
	if (s.godMode) {
		return copy.newTeam.situation.godMode;
	}
	if (view.disabled) {
		return copy.newTeam.situation.gone;
	}
	return view.otherTeamsWantToHire
		? copy.newTeam.situation.offers
		: copy.newTeam.situation.weakest;
};

export const optionLabel = (t: Candidate, view: NewTeamView, userTid: number) =>
	(view.expansion || view.otherTeamsWantToHire) && t.tid === userTid
		? fill(copy.newTeam.stay, { team: `${t.region} ${t.name}` })
		: `${t.region} ${t.name}`;

export const historyItems = (h: Candidate["total"]): StatItem[] => [
	{
		label: copy.terms.record.label,
		value: helpers.formatRecord(h),
		note: helpers.roundWinp(h.winp),
	},
	{
		label: copy.newTeam.history.finals,
		value: `${h.championships}-${h.finalsAppearances - h.championships}`,
	},
	{
		label: copy.newTeam.history.lastTitle,
		value: h.lastChampionship ?? copy.newTeam.history.never,
	},
];

export const abilityOf = (p: TopPlayer) => scoutedRating(p.ratings, "ovr");

export const lastSeasonText = (t: Candidate) => {
	const record = helpers.formatRecord(t.seasonAttrs);
	return t.roundsWonText
		? `${record}, ${t.roundsWonText.toLowerCase()}`
		: record;
};
