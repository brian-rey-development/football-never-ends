import { clamp } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { deliverMessage } from "../../util/deliverMessage.ts";
import type { OwnerMood } from "../../../common/types/messages.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import { COURT } from "../../../common/constants.ts";
import { choice } from "../../../common/random.ts";
import { firedLetter, ownerLetter } from "./ownerLetter.ts";
import { letterFacts } from "./ownerLetterFacts.ts";
import { escapeHtml } from "../../../common/escapeHtml.ts";
import { cleanGmName } from "../../../common/userGm.ts";
import { activePlanTerm } from "../executive/owner/index.ts";
import { fireThreshold, shieldedBySeason } from "../executive/owner/index.ts";
import { loadStaffContext } from "../executive/coach/index.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

// The owner writes to the GM by first name, the way a letter between two people opens
const greeting = () => {
	const name = cleanGmName(g.get("gmFirstName"));
	return name !== "" ? `<p>${escapeHtml(name)},</p>` : "";
};

const paragraphs = (texts: readonly string[]) =>
	texts.map((text) => `<p>${text}</p>`).join("");

const moodTexts = ["Horrible!", "Bad.", "Pretty good.", "Good.", "Excellent!"];

const getMoodScore = (total: number, deltas: boolean = false) => {
	if (total >= (deltas ? 0.5 : 2)) {
		return 4;
	}

	if (total >= (deltas ? 0.25 : 1)) {
		return 3;
	}

	if (total >= 0) {
		return 2;
	}

	if (total > (deltas ? -0.25 : -0.5)) {
		return 1;
	}

	return 0;
};

const NEUTRAL_MOOD: OwnerMood = {
	money: 0,
	playoffs: 0,
	wins: 0,
};

const moodTotal = (mood: OwnerMood) => mood.wins + mood.playoffs + mood.money;

// Check for some challenge modes that can result in being fired
const challengeFiringParagraphs = (teamSeasons: TeamSeason[]) => {
	const texts: string[] = [];
	if (g.get("challengeFiredLuxuryTax")) {
		const latestSeason = teamSeasons.at(-1);
		if (latestSeason && latestSeason.expenses.luxuryTax > 0) {
			texts.push(
				'<p>You paid the luxury tax with the "You\'re fired if you pay the luxury tax" challenge mode enabled!</p>',
			);
		}
	}
	if (g.get("challengeFiredMissPlayoffs")) {
		const latestSeason = teamSeasons.at(-1);
		if (latestSeason && latestSeason.playoffRoundsWon < 0) {
			texts.push(
				'<p>You missed the playoffs with the "You\'re fired if you miss the playoffs" challenge mode enabled!</p>',
			);
		}
	}
	return texts;
};

const getOverallText = (currentTotal: number) => {
	if (g.get("season") < g.get("gracePeriodEnd")) {
		return "It's too early to judge you.";
	}
	if (g.get("godMode")) {
		return "You're using God Mode, so who cares what I think?";
	}
	return moodTexts[getMoodScore(currentTotal)];
};

const getThisYearText = (
	currentTotal: number,
	deltas: OwnerMood,
	cappedDeltas: OwnerMood,
) => {
	const deltasMoodScore = getMoodScore(moodTotal(deltas), true);
	const cappedDeltasMoodScore = getMoodScore(moodTotal(cappedDeltas), true);

	// Average the capped and uncapped scores, unless perfect
	const avgMoodScore =
		currentTotal >= 2.99
			? deltasMoodScore
			: Math.round((deltasMoodScore + cappedDeltasMoodScore) / 2);
	return moodTexts[avgMoodScore];
};

const adviceForPositiveTotal = (deltas: OwnerMood) => {
	if (deltas.playoffs >= 0 && deltas.wins >= 0) {
		return deltas.money < 0
			? `Keep it up on the ${COURT}, but I need more money.`
			: "Keep it up.";
	}
	const text = "Hopefully you'll win some more games next season.";
	return deltas.money < 0
		? `${text} And try to make some more money too!`
		: text;
};

const adviceForNegativeTotal = (deltas: OwnerMood) => {
	if (deltas.playoffs >= 0 && deltas.wins >= 0 && deltas.money >= 0) {
		return "Keep it up.";
	}
	if (deltas.playoffs < 0 && deltas.money < 0) {
		return "Somehow you need to win more and make more money.";
	}
	if (deltas.playoffs < 0) {
		return "Win some more games next season.";
	}
	if (deltas.money < 0) {
		return "Be careful about losing too much money.";
	}
};

const getBaseAdvice = (currentTotal: number, deltas: OwnerMood) =>
	currentTotal >= 0
		? adviceForPositiveTotal(deltas)
		: adviceForNegativeTotal(deltas);

const firingWarning = (
	currentTotal: number,
	deltas: OwnerMood,
	firedTotal: number,
) => {
	const oneMore = currentTotal + deltas.money + deltas.playoffs + deltas.wins;
	const twoMore =
		currentTotal + 2 * (deltas.money + deltas.playoffs + deltas.wins);
	if (oneMore < firedTotal) {
		return "Another season like that and you're fired!";
	}
	if (twoMore < firedTotal) {
		return "A couple more seasons like that and you're fired!";
	}
};

const getAdvice = (
	currentTotal: number,
	deltas: OwnerMood,
	firedTotal: number,
) => {
	const warning =
		g.get("season") >= g.get("gracePeriodEnd")
			? firingWarning(currentTotal, deltas, firedTotal)
			: undefined;
	return warning ?? getBaseAdvice(currentTotal, deltas);
};

const fallbackReview = (
	currentTotal: number,
	deltas: OwnerMood,
	cappedDeltas: OwnerMood,
	firedTotal: number,
) => {
	const overall = getOverallText(currentTotal);
	const thisYear = getThisYearText(currentTotal, deltas, cappedDeltas);
	const advice = getAdvice(currentTotal, deltas, firedTotal);
	const text = `<p>This year: ${thisYear}</p><p>Overall: ${overall}</p>`;
	return advice ? `${text}<p>${advice}</p>` : text;
};

const writeReviewLetter = async (
	currentTotal: number,
	deltas: OwnerMood,
	cappedDeltas: OwnerMood,
	firedTotal: number,
) => {
	const facts = await letterFacts(currentTotal, deltas, firedTotal);
	const m = facts
		? paragraphs(ownerLetter(facts, choice))
		: fallbackReview(currentTotal, deltas, cappedDeltas, firedTotal);

	const prob = clamp(currentTotal, 0, 3) / 3;
	const otherTeamsWantToHire = Math.random() < prob;
	await setGameAttributes({ otherTeamsWantToHire });
	return m;
};

const getFiredText = (currentMood: OwnerMood) => {
	const losing = currentMood.wins < 0 && currentMood.playoffs < 0;
	const winning = currentMood.wins >= 0 && currentMood.playoffs >= 0;
	const brokeEven = currentMood.money >= 0;

	if (losing && !brokeEven) {
		return "<p>You've been an all-around disappointment. You're fired.</p>";
	}
	if (winning && !brokeEven) {
		return "<p>You've won some games, but you're just not making me enough profit. It's not all about wins and losses, dollars matter too. You're fired.</p>";
	}
	if (losing && brokeEven) {
		return `<p>I like that you've made a nice profit for me, but you're not putting a competitive team on the ${COURT}. We need a new direction. You're fired.</p>`;
	}
	return "<p>You're fired.</p>";
};

const writeFiredLetter = async (
	currentMood: OwnerMood,
	currentTotal: number,
	deltas: OwnerMood,
	firedTotal: number,
) => {
	const facts = await letterFacts(currentTotal, deltas, firedTotal);
	if (facts) {
		return paragraphs(firedLetter(facts, currentMood, choice));
	}
	return getFiredText(currentMood);
};

const getMoods = async () => {
	// No need for seasons before you GMed this team or more than 10 years old, but also make sure we always have g.get("season")
	const minSeason = Math.min(
		g.get("season"),
		Math.max(g.get("gracePeriodEnd") - 2, g.get("season") - 9),
	);
	const teamSeasons = await idb.merged.teamSeasons.getAll({
		tid: g.get("userTid"),
		seasons: [minSeason, g.get("season")],
	});
	const moods = teamSeasons.map((ts) => {
		return ts.ownerMood ?? { ...NEUTRAL_MOOD };
	});
	return { teamSeasons, moods };
};

type LetterInputs = {
	teamSeasons: TeamSeason[];
	moods: OwnerMood[];
	deltas: OwnerMood;
	cappedDeltas: OwnerMood;
	firedTotal: number;
};

const isFired = (
	currentTotal: number,
	firedTotal: number,
	latestSeason: TeamSeason | undefined,
) =>
	currentTotal <= firedTotal &&
	g.get("season") >= g.get("gracePeriodEnd") &&
	!g.get("godMode") &&
	!(latestSeason && shieldedBySeason(latestSeason));

const writeLetterBody = async (inputs: LetterInputs) => {
	const { teamSeasons, deltas, cappedDeltas, firedTotal } = inputs;
	const challengeFirings = challengeFiringParagraphs(teamSeasons);
	// If challenge mode didn't trigger a firing, do normal stuff
	if (challengeFirings.length > 0) {
		return { text: challengeFirings.join(""), fired: true };
	}

	const currentMood = inputs.moods.at(-1) ?? { ...NEUTRAL_MOOD };
	const currentTotal = moodTotal(currentMood);
	const fired = isFired(currentTotal, firedTotal, teamSeasons.at(-1));

	const text = fired
		? await writeFiredLetter(currentMood, currentTotal, deltas, firedTotal)
		: await writeReviewLetter(currentTotal, deltas, cappedDeltas, firedTotal);
	return { text, fired };
};

const announceFiring = async () => {
	const hiring = helpers.leagueUrl(["new_team"]);
	await setGameAttributes({
		gameOver: true,
	});
	return `<p>A few other teams are looking for a general manager, and you can <a href="${hiring}">see their openings here</a>.</p>`;
};

// If auto play seasons or multi team mode, no messages - keep in sync with updateOwnerMood
const messagesSuppressed = () =>
	local.autoPlayUntil || g.get("spectator") || g.get("userTids").length > 1;

const loadFiredTotal = async () => {
	const staff = (await loadStaffContext()).forTeam(g.get("userTid"));
	const plan = (await activePlanTerm(g.get("userTid"), g.get("season")))
		?.direction;
	return { staff, firedTotal: fireThreshold(staff.ownerTraits, plan) };
};

const deliverEvaluation = (
	text: string,
	moods: OwnerMood[],
	owner: { firstName: string; lastName: string } | undefined,
) =>
	deliverMessage({
		read: false,
		from: owner ? `${owner.firstName} ${owner.lastName}` : "The Owner",
		year: g.get("season"),
		text,
		subject: "Annual performance evaluation",
		tid: g.get("userTid"),
		ownerMoods: moods,
	});

export const genMessage = async (
	deltas: OwnerMood,
	cappedDeltas: OwnerMood,
) => {
	if (messagesSuppressed()) {
		return;
	}

	const { teamSeasons, moods } = await getMoods();
	const { staff, firedTotal } = await loadFiredTotal();
	const inputs = { teamSeasons, moods, deltas, cappedDeltas, firedTotal };
	const body = await writeLetterBody(inputs);
	const hiring = body.fired ? await announceFiring() : "";

	await deliverEvaluation(greeting() + body.text + hiring, moods, staff.owner);
};
