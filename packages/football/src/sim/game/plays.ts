import type { GameSimHost } from "./host.ts";
import type { getPlayType } from "./playCalling.ts";
import { doKneel, type RunHost } from "./run.ts";
import { doFieldGoal, type FieldGoalHost } from "./specialTeams/fieldGoal.ts";
import { doKickoff, type KickoffHost } from "./specialTeams/kickoff.ts";
import { doPunt, type PuntHost } from "./specialTeams/punt.ts";
import {
	doTwoPointConversion,
	type TwoPointHost,
} from "./specialTeams/twoPoint.ts";

export type PlayCall = ReturnType<typeof getPlayType>;

export type PlaysHost = KickoffHost &
	FieldGoalHost &
	TwoPointHost &
	PuntHost &
	RunHost &
	Pick<
		GameSimHost,
		"field" | "clockState" | "field" | "playByPlay" | "doPass" | "doRun"
	>;

const FOURTH_DOWN = 4;

const logGoingForIt = (sim: PlaysHost) => {
	if (sim.field.down === FOURTH_DOWN) {
		sim.playByPlay.logEvent({
			type: "goingForItOn4th",
			clock: sim.clockState.clock,
			t: sim.field.o,
		});
	}
};

export const runPlay = (sim: PlaysHost, playType: PlayCall): number => {
	switch (playType) {
		case "kickoff":
			return doKickoff(sim);
		case "onsideKick":
			return doKickoff(sim, true);
		case "extraPoint":
		case "fieldGoal":
		case "fieldGoalLate":
			return doFieldGoal(sim, playType);
		case "twoPointConversion":
			return doTwoPointConversion(sim);
		case "punt":
			return doPunt(sim);
		case "pass":
			logGoingForIt(sim);
			return sim.doPass();
		case "run":
			logGoingForIt(sim);
			return sim.doRun();
		case "kneel":
			return doKneel(sim);
	}
};
