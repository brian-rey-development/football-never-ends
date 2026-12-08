import type { BugSide } from "@fne/ui";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "../../util/playback/downAndDistance.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import { copy, fill } from "../../copy.ts";

type Team = {
	abbrev: string;
	colors?: readonly string[];
	imgURL?: string;
	imgURLSmall?: string;
	pts: number;
	timeouts?: number;
};

type Teams = readonly [Team, Team];

const sideOf = (team: Team, hasBall: boolean): BugSide => ({
	abbrev: team.abbrev,
	logo: team.imgURLSmall ?? team.imgURL,
	color: team.colors?.[0],
	score: team.pts,
	hasBall,
	timeouts: team.timeouts,
});

const situationOf = (play: Play, teams: Teams) => {
	if (play.kind === "kickoff") {
		return copy.liveGame.play.kindText.kickoff;
	}
	if (play.kind === "conversion") {
		return copy.liveGame.play.kindText.conversion;
	}
	const own = teams[play.t].abbrev;
	const opp = teams[play.t === 0 ? 1 : 0].abbrev;
	return fill(copy.liveGame.scoreboard.situation, {
		down: formatDownAndDistance(play.down, play.toGo, play.scrimmage),
		pos: scrimmageToFieldPos(play.scrimmage, own, opp),
	});
};

// The away team, teams[1], reads first
export const castBug = (
	teams: Teams,
	current: Play | undefined,
	gameOver: boolean,
) => {
	const live = gameOver ? undefined : current;
	return {
		sides: [
			sideOf(teams[1], live?.t === 1),
			sideOf(teams[0], live?.t === 0),
		] as const,
		situation: live && situationOf(live, teams),
	};
};
