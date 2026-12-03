import { signed } from "@fne/kernel";
import type { RunLane } from "@fne/football";
import type { Play } from "../../util/matchCenter/index.ts";
import type { IconName } from "./icons.tsx";
import { type TeamLabel } from "./format.ts";
import { copy, fill } from "../../copy.ts";

export type Level = "routine" | "big" | "turnover" | "score";

export type PlayText = {
	icon: IconName;
	title: string;
	detail?: string;
};

type Teams = readonly [TeamLabel, TeamLabel];

const EXPLOSIVE_RUN = 10;
const EXPLOSIVE_PASS = 20;

const LANE_PHRASES: Record<RunLane, string> = copy.liveGame.playText.lanes;

const last = (name: string | undefined, fallback: string) =>
	name?.split(" ").slice(1).join(" ") || name || fallback;

const isExplosive = (play: Play) =>
	(play.kind === "run" && play.yards >= EXPLOSIVE_RUN) ||
	(play.kind === "pass" && play.yards >= EXPLOSIVE_PASS);

export const levelOf = (play: Play): Level => {
	if (play.points[play.t] > 0 && play.kind !== "conversion") {
		return "score";
	}
	if (play.turnover) {
		return "turnover";
	}
	return isExplosive(play) || play.kind === "sack" ? "big" : "routine";
};

const passText = (play: Play): PlayText => {
	const pass = play.pass!;
	const [qb, target] = [
		last(pass.passer, copy.liveGame.playText.pass),
		last(pass.target, ""),
	];
	const to = target ? fill(copy.liveGame.playText.to, { target }) : "";
	if (pass.intercepted) {
		return {
			icon: "turnover",
			title: fill(copy.liveGame.playText.intercepted, {
				qb,
				defender: last(play.defender, copy.liveGame.playText.defense),
			}),
		};
	}
	if (play.touchdown) {
		return {
			icon: "touchdown",
			title: fill(copy.liveGame.playText.touchdownPass, { qb, to }),
		};
	}
	return pass.complete
		? {
				icon: "pass",
				title: fill(copy.liveGame.playText.completes, { qb, to }),
			}
		: {
				icon: "pass",
				title: fill(copy.liveGame.playText.incomplete, {
					qb,
					intended: target
						? fill(copy.liveGame.playText.intended, { target })
						: "",
				}),
			};
};

const runText = (play: Play): PlayText => {
	const rusher = last(play.run?.rusher, copy.liveGame.playText.run);
	if (play.touchdown) {
		return {
			icon: "touchdown",
			title: fill(copy.liveGame.playText.touchdownRun, { rusher }),
		};
	}
	const lane = play.run?.lane;
	return {
		icon: "run",
		title: fill(copy.liveGame.playText.rushes, {
			rusher,
			lane: lane ? LANE_PHRASES[lane] : "",
		}).trim(),
	};
};

const returnText = (play: Play) => {
	const kick = play.kick;
	if (kick?.returner) {
		return fill(copy.liveGame.playText.returns, {
			returner: last(kick.returner, ""),
			yards: kick.returnYds ?? 0,
		});
	}
	return kick?.touchback ? copy.liveGame.playText.touchback : undefined;
};

const kickText = (play: Play): PlayText => {
	const kicker = last(play.kick?.kicker, "");
	const title =
		play.kind === "punt"
			? fill(
					kicker ? copy.liveGame.playText.punts : copy.liveGame.playText.punt,
					{
						kicker,
						yards: play.kick?.yds ?? "",
					},
				)
			: kicker
				? fill(copy.liveGame.playText.kicksOff, { kicker })
				: copy.liveGame.playText.kickoff;
	return {
		icon: "kickoff",
		title: title.replace(/ {2,}/g, " ").trim(),
		detail: returnText(play),
	};
};

const fieldGoalText = (play: Play): PlayText => {
	const kicker = last(play.kick?.kicker, copy.liveGame.playText.kicker);
	const yards = play.kick
		? fill(copy.liveGame.playText.fieldGoalYards, { n: play.kick.yds })
		: "";
	return play.kick?.made
		? {
				icon: "fieldGoal",
				title: fill(copy.liveGame.playText.fieldGoalGood, { kicker, yards }),
			}
		: {
				icon: "fieldGoal",
				title: fill(copy.liveGame.playText.fieldGoalMiss, { kicker, yards }),
			};
};

const CONVERSION_TITLES: Record<number, string> = {
	1: copy.liveGame.playText.extraPointGood,
	2: copy.liveGame.playText.twoPointGood,
};

const penaltyText = (play: Play, teams: Teams): PlayText => {
	const pen = play.penalty;
	if (!pen) {
		return { icon: "flag", title: copy.liveGame.playText.penalty };
	}
	const name = pen.name.charAt(0).toUpperCase() + pen.name.slice(1);
	const who = [
		fill(copy.liveGame.playText.penaltyOn, { abbrev: teams[pen.t].abbrev }),
		pen.player,
		pen.accepted ? copy.liveGame.play.accepted : copy.liveGame.play.declined,
	];
	return { icon: "flag", title: name, detail: who.filter(Boolean).join(" · ") };
};

const baseText = (play: Play, teams: Teams): PlayText | undefined => {
	switch (play.kind) {
		case "pass":
			return play.pass ? passText(play) : undefined;
		case "run":
			return runText(play);
		case "sack":
			return {
				icon: "sack",
				title: fill(copy.liveGame.playText.sacked, {
					qb: last(play.passer, copy.liveGame.playText.quarterback),
					defender: last(play.defender, copy.liveGame.playText.defense),
				}),
			};
		case "kneel":
			return {
				icon: "kneel",
				title: fill(copy.liveGame.playText.kneels, {
					qb: last(play.passer, copy.liveGame.playText.quarterback),
				}),
			};
		case "punt":
		case "kickoff":
			return kickText(play);
		case "fieldGoal":
			return fieldGoalText(play);
		case "conversion":
			return {
				icon: play.points[play.t] === 2 ? "twoPoint" : "extraPoint",
				title:
					CONVERSION_TITLES[play.points[play.t]] ??
					copy.liveGame.playText.conversionFails,
			};
		case "penalty":
			return penaltyText(play, teams);
		default:
			return undefined;
	}
};

const carrierOf = (play: Play) =>
	play.run?.rusher ?? play.pass?.target ?? play.passer ?? play.kick?.returner;

// A lost fumble outranks whatever the play was, so it leads the line
export const describePlay = (
	play: Play,
	teams: Teams,
): PlayText | undefined => {
	const text = baseText(play, teams);
	if (!text || !play.turnover || play.pass?.intercepted) {
		return text;
	}
	const recovered = play.defender
		? fill(copy.liveGame.playText.recoveredBy, {
				name: last(play.defender, ""),
			})
		: "";
	return {
		icon: "fumble",
		title: fill(copy.liveGame.playText.fumbles, {
			carrier: last(carrierOf(play), copy.liveGame.playText.ballCarrier),
			recovered,
		}),
		detail: text.title,
	};
};

const GAINING_KINDS: ReadonlySet<Play["kind"]> = new Set([
	"pass",
	"run",
	"sack",
	"kneel",
]);

export const playYards = (play: Play) => {
	if (play.kind === "penalty") {
		const pen = play.penalty;
		return pen?.accepted
			? signed(pen.t === play.t ? -pen.yds : pen.yds, 0)
			: "";
	}
	if (!GAINING_KINDS.has(play.kind) || (play.pass && !play.pass.complete)) {
		return "";
	}
	return signed(play.yards, 0);
};
