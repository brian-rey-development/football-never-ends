import { DESPERATION_PASS_SHARES } from "../../generated/clockFit.ts";
import {
	SCRAMBLE_MAX_BREAKAWAY_EXTRA,
	SCRAMBLE_MAX_YARDS,
	SCRAMBLE_MIN_YARDS,
} from "../dropbackRates.ts";
import { KNEEL_TIMEOUT_LEAD_LIMIT } from "../kneelRules.ts";
import { MAX_INT_PROB, MAX_SACK_PROB, NO_STATE_EFFECT } from "../passModel.ts";
import {
	LATE_PHASE_SHARE,
	PHASE_FINAL_MINUTES,
	PHASE_LATE_MIDDLE,
	PHASE_LATE_GAME_OPEN,
} from "../situation.ts";
import { type GameSim } from "./GameSim.ts";
import { Play } from "./Play.ts";
import { NO_COMPOSITES } from "./PlayState.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import { drawAirYds, currentPassStateEffect } from "./pass.ts";
import { probPass, timePhaseOf } from "./playCalling.ts";
import { scrambleYdsRaw } from "./run.ts";
import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { makeGame } from "./testing/game.ts";
import type { GameSimSettings } from "./settings.ts";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

test("kick a field goal when down 2 at the end of the game and there is little time left", () => {
	const game = makeGame();

	// Down by 2, 4th quarter, ball on the opp 20 yard line, 6 seconds left
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = 0;
	game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts];
	game.team[1].stat.pts = 2;
	game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts];
	game.field.scrimmage = 80;
	game.clockState.clock = 0.01;
	game.currentPlay = new Play(game);

	assert.strictEqual(game.getPlayType(), "fieldGoalLate");
});

test("kick a field goal on 4th down to take the lead late in the game", () => {
	const game = makeGame();
	game.rules.probMadeFieldGoal = () => 0.75;

	const situationsToAlwaysKick = [
		{
			ptsDown: 2,
			clock: 2,
		},
		{
			ptsDown: 1,
			clock: 2,
		},
		{
			ptsDown: 0,
			clock: 2,
		},
		{
			ptsDown: -4,
			clock: 2,
		},
		{
			ptsDown: -5,
			clock: 2,
		},
		{
			ptsDown: -6,
			clock: 2,
		},
		{
			ptsDown: -7,
			clock: 2,
		},
		{
			ptsDown: -8,
			clock: 2,
		},
	];

	// 4th quarter, 4th down, ball on the opp 20 yard line
	for (const { ptsDown, clock } of situationsToAlwaysKick) {
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.team[0].stat.pts = 10;
		game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts];
		game.team[1].stat.pts = game.team[0].stat.pts + ptsDown;
		game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts];
		game.field.scrimmage = 80;
		game.clockState.clock = clock;
		game.field.down = 4;
		game.currentPlay = new Play(game);

		assert.strictEqual(game.getPlayType(), "fieldGoal");
	}
});

test("kick a field goal at the end of the 2nd quarter rather than running out the clock", () => {
	const game = makeGame();

	// Arbitrary score, 2nd quarter, ball on the opp 20 yard line, 6 seconds left
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = Math.round(Math.random() * 100);
	game.team[0].stat.ptsQtrs = [0, game.team[0].stat.pts];
	game.team[1].stat.pts = Math.round(Math.random() * 100);
	game.team[1].stat.ptsQtrs = [0, game.team[1].stat.pts];
	game.field.scrimmage = 80;
	game.clockState.clock = 0.01;
	game.currentPlay = new Play(game);

	assert.strictEqual(game.getPlayType(), "fieldGoalLate");
});

test("kick a field goal at the end of the last overtime in a tie game rather than running out the clock", () => {
	const game = makeGame({ settings: { maxOvertimes: 1 } });

	// Arbitrary score, 2nd quarter, ball on the opp 20 yard line, 6 seconds left
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = 21;
	game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts, 0];
	game.team[1].stat.pts = game.team[0].stat.pts;
	game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts, 0];
	game.field.scrimmage = 80;
	game.clockState.clock = 3 / 60;
	game.overtimes = 1;
	game.overtimeState = "bothTeamsPossessed";
	game.currentPlay = new Play(game);

	assert.strictEqual(game.getPlayType(), "fieldGoalLate");
});

test("kick a field goal in overtime if it will win the game and is very likely to go in", () => {
	const game = makeGame();

	// Arbitrary score, 2nd quarter, ball on the opp 20 yard line, 6 seconds left
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = 21;
	game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts, 0];
	game.team[1].stat.pts = game.team[0].stat.pts;
	game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts, 0];
	game.field.scrimmage = 90;
	game.clockState.clock = 10;
	game.overtimes = 1;
	game.overtimeState = "firstPossession";
	game.rules.probMadeFieldGoal = () => 0.99;
	game.currentPlay = new Play(game);

	assert(game.getPlayType() !== "fieldGoal");

	game.overtimeState = "bothTeamsPossessed";

	assert.strictEqual(game.getPlayType(), "fieldGoal");
});

describe("kneel to run out the clock", () => {
	const initKneelSituation = ({
		down,
		lead,
		oppTimeouts,
		scrimmage = 70,
		seconds,
	}: {
		down: number;
		lead: number;
		oppTimeouts: number;
		scrimmage?: number;
		seconds: number;
	}) => {
		const game = makeGame();
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.team[0].stat.pts = lead;
		game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts];
		game.team[1].stat.pts = 0;
		game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts];
		game.field.down = down;
		game.field.toGo = 10;
		game.field.scrimmage = scrimmage;
		game.clockState.clock = seconds / 60;
		game.clockState.timeouts = [3, oppTimeouts];
		game.currentPlay = new Play(game);
		return game;
	};

	test("kneel rather than kick a field goal with a big lead at the end of the game, even if the opponent has timeouts", () => {
		const game = initKneelSituation({
			down: 3,
			lead: 27,
			oppTimeouts: 3,
			seconds: 5,
		});

		assert.strictEqual(game.getPlayType(), "kneel");
	});

	test("kneel when the lead is too big for the opponent to use its timeouts, as the NFL does", () => {
		const game = initKneelSituation({
			down: 1,
			lead: KNEEL_TIMEOUT_LEAD_LIMIT,
			oppTimeouts: 3,
			seconds: 80,
		});

		assert.strictEqual(game.getPlayType(), "kneel");
	});

	test("do not kneel when the opponent could still use its timeouts to get the ball back", () => {
		const game = initKneelSituation({
			down: 1,
			lead: KNEEL_TIMEOUT_LEAD_LIMIT - 1,
			oppTimeouts: 3,
			seconds: 80,
		});

		assert.notStrictEqual(game.getPlayType(), "kneel");
	});

	test("kneel on 4th down if it will use up the rest of the time", () => {
		const game = initKneelSituation({
			down: 4,
			lead: 3,
			oppTimeouts: 0,
			seconds: 1,
		});

		assert.strictEqual(game.getPlayType(), "kneel");
	});

	test("don't kneel on 4th down if there will be time left after a turnover on downs", () => {
		const game = initKneelSituation({
			down: 4,
			lead: 3,
			oppTimeouts: 0,
			seconds: 5,
		});

		assert.notStrictEqual(game.getPlayType(), "kneel");
	});

	test("kneel near own end zone if there's only room for the kneels needed to run out the clock", () => {
		// 2 kneels needed, so 4 kneels worth of room is not necessary
		const game = initKneelSituation({
			down: 1,
			lead: 3,
			oppTimeouts: 0,
			scrimmage: 8,
			seconds: 60,
		});

		assert.strictEqual(game.getPlayType(), "kneel");
	});
});

describe("go down rather than score a TD to run out the clock", () => {
	const initGoDownSituation = ({
		lead,
		scrimmage = 70,
		seconds,
		toGo = 10,
	}: {
		lead: number;
		scrimmage?: number;
		seconds: number;
		toGo?: number;
	}) => {
		const game = makeGame();
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.team[0].stat.pts = lead;
		game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts];
		game.team[1].stat.pts = 0;
		game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts];
		game.field.down = 1;
		game.field.toGo = toGo;
		game.field.scrimmage = scrimmage;
		game.clockState.clock = seconds / 60;
		game.clockState.timeouts = [0, 0];
		game.currentPlay = new Play(game);
		game.rules.probForgetToGoDown = () => 0;
		return game;
	};

	test("go down a few yards past the first down line if leading and kneeling will run out the clock", () => {
		const game = initGoDownSituation({
			lead: 1,
			seconds: 30,
		});

		const yds = boundedYdsBallCarrier(game, 100);
		assert(yds >= 13 && yds <= 16, `yds: ${yds}`);
	});

	test("don't change a play that doesn't get past the first down line", () => {
		const game = initGoDownSituation({
			lead: 1,
			seconds: 30,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 5), 5);
	});

	test("go down far enough from own end zone to have room to kneel", () => {
		const game = initGoDownSituation({
			lead: 1,
			scrimmage: 3,
			seconds: 30,
			toGo: 2,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 17);
	});

	test("go down just short of the goal line if the first down line is close to it", () => {
		const game = initGoDownSituation({
			lead: 1,
			scrimmage: 85,
			seconds: 30,
		});

		const yds = boundedYdsBallCarrier(game, 100);
		assert(yds >= 13 && yds <= 14, `yds: ${yds}`);
	});

	test("go down at the 1 yard line if it's goal to go", () => {
		const game = initGoDownSituation({
			lead: 1,
			scrimmage: 95,
			seconds: 30,
			toGo: 5,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 4);
	});

	test("score if the ball carrier forgets to go down", () => {
		const game = initGoDownSituation({
			lead: 1,
			seconds: 30,
		});
		game.rules.probForgetToGoDown = () => 1;

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 30);
	});

	test("score if there is too much time left to kneel out the clock", () => {
		const game = initGoDownSituation({
			lead: 1,
			seconds: 200,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 30);
	});

	test("score if the lead is big enough that there's no risk", () => {
		const game = initGoDownSituation({
			lead: 11,
			seconds: 30,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 30);
	});

	test("score if not leading", () => {
		const game = initGoDownSituation({
			lead: 0,
			seconds: 30,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 30);
	});

	test("don't return an interception if leading and kneeling will run out the clock", () => {
		const game = initGoDownSituation({
			lead: -1,
			seconds: 30,
		});

		game.currentPlay.addEvent({
			type: "possessionChange",
			subtype: "turnover",
			yds: 0,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 0);
	});

	test("return an interception in the end zone far enough to have room to kneel", () => {
		const game = initGoDownSituation({
			lead: -1,
			seconds: 30,
		});

		// Intercepted 5 yards deep in the end zone
		game.currentPlay.addEvent({
			type: "possessionChange",
			subtype: "turnover",
			yds: 35,
		});

		assert.strictEqual(boundedYdsBallCarrier(game, 100), 25);
	});
});

test("go for 2 after a touchdown if there is no healthy kicker", () => {
	const game = makeGame();
	game.awaitingKickoff = undefined;
	game.awaitingAfterTouchdown = true;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.ptsQtrs = [6];
	game.team[1].stat.ptsQtrs = [0];
	game.team[0].stat.pts = 6;
	game.team[1].stat.pts = 0;
	for (const p of game.team[0].depth.K) {
		p.injured = true;
	}

	for (let i = 0; i < 20; i++) {
		assert.strictEqual(game.getPlayType(), "twoPointConversion");
	}
});

test("don't punt when down late, and usually pass", () => {
	// Down by 7, 4th quarter, ball on own 20 yard line, 4th down, 1:30 left
	const game = makeGame();
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = 0;
	game.team[0].stat.ptsQtrs = [0, 0, 0, game.team[0].stat.pts];
	game.team[1].stat.pts = 7;
	game.team[1].stat.ptsQtrs = [0, 0, 0, game.team[1].stat.pts];
	game.field.down = 4;
	game.field.scrimmage = 20;
	game.clockState.clock = 1.5;
	game.currentPlay = new Play(game);

	let numRun = 0;
	for (let i = 0; i < 100; i++) {
		const playType = game.getPlayType();
		assert(playType === "run" || playType === "pass");
		if (playType === "run") {
			numRun += 1;
		}
	}

	// Should really be a 12% chance
	assert(numRun <= 28);
});

test("sack on 4th down gets recorded on correct team", () => {
	const game = makeGame();

	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.scrimmage = 20;
	game.field.down = 4;
	game.currentPlay = new Play(game);

	// Sacks always happen, no penalties
	game.rules.probSack = () => 1;
	game.rules.probFumble = () => 0;
	game.rules.checkPenalties = () => false;

	game.doPass();
	game.currentPlay.commit(false);

	assert.strictEqual(game.team[0].stat.defSk, 0);
	assert.strictEqual(game.team[1].stat.defSk, 1);

	// Possession changed
	assert.strictEqual(game.field.o, 1);
	assert.strictEqual(game.field.d, 0);
});

test("interception on 4th down works", () => {
	const game = makeGame();

	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.scrimmage = 20;
	game.field.toGo = 1;
	game.field.down = 4;
	game.currentPlay = new Play(game);

	// Always interception
	game.rules.probSack = () => 0;
	game.rules.probFumble = () => 0;
	game.rules.probInt = () => 1;
	game.rules.probScramble = () => 0;
	game.rules.checkPenalties = () => false;

	game.doPass();
	game.currentPlay.commit(false);

	assert.strictEqual(game.team[0].stat.defInt, 0);
	assert.strictEqual(game.team[1].stat.defInt, 1);

	// Possession changed
	assert.strictEqual(game.field.o, 1);
	assert.strictEqual(game.field.d, 0);
});

test("OT ends after failed 4th down conversion if 1st team kicked a FG", () => {
	// Down by 3, overtime, ball on own 20 yard line, 4th down, 1:30 left
	const game = makeGame();
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.team[0].stat.pts = 0;
	game.team[0].stat.ptsQtrs = [0, 0, 0, 0, game.team[0].stat.pts];
	game.team[1].stat.pts = 3;
	game.team[1].stat.ptsQtrs = [0, 0, 0, 0, game.team[1].stat.pts];
	game.field.down = 4;
	game.field.scrimmage = 20;
	game.clockState.clock = 1.5;
	game.overtimeState = "secondPossession";

	// Sacks always happen, no penalties
	game.getPlayType = () => "pass";
	game.rules.probSack = () => 1;
	game.rules.probFumble = () => 0;
	game.rules.checkPenalties = () => false;

	game.simPlay();

	assert.strictEqual(game.overtimeState, "over");

	// Possession changed
	assert.strictEqual(game.field.o, 1);
	assert.strictEqual(game.field.d, 0);
});

test("fumble recovered by offense should only cost one down", () => {
	const game = makeGame();

	// No penalties, run the ball
	game.rules.checkPenalties = () => false;
	game.getPlayType = () => "run";

	// Keep doing it until offense recovers
	while (true) {
		game.awaitingKickoff = undefined;
		game.awaitingAfterTouchdown = false;
		game.field.o = 0;
		game.field.d = 1;
		game.field.down = 1;
		game.field.toGo = 10;
		game.field.scrimmage = 20;
		game.clockState.clock = 20;

		// Just one fumble, not double fumble
		let fumbled = false;
		game.rules.probFumble = () => {
			if (fumbled) {
				return 0;
			}

			fumbled = true;
			return 1;
		};

		game.simPlay();

		// Looking for the offense to recover, and not for a first down
		if (
			game.field.o === 0 &&
			game.field.scrimmage < 30 &&
			!game.awaitingAfterTouchdown
		) {
			break;
		}
	}

	assert.strictEqual(game.field.down, 2);

	// No possession change
	assert.strictEqual(game.field.o, 0);
	assert.strictEqual(game.field.d, 1);
});

describe("probPass", () => {
	const setUp = (
		down: number,
		toGo: number,
		settings: Partial<GameSimSettings> = {},
	) => {
		const game = makeGame({ settings });
		game.field.o = 0;
		game.field.d = 1;
		game.team[0].stat.pts = 10;
		game.team[1].stat.pts = 10;
		game.team[0].stat.ptsQtrs = [10];
		game.team[1].stat.ptsQtrs = [10];
		game.field.scrimmage = 50;
		game.clockState.clock = 10;
		game.field.down = down;
		game.field.toGo = toGo;
		return game;
	};

	test("3rd and 10 passes far more than 2nd and 1 for the same team", () => {
		const thirdAndLong = probPass(setUp(3, 10));
		const secondAndShort = probPass(setUp(2, 1));
		assert.isAbove(thirdAndLong, 0.8);
		assert.isBelow(secondAndShort, 0.45);
	});

	test("talent changes the odds only modestly", () => {
		const game = setUp(1, 10);
		game.rules.getTalentPassOdds = () => 0.6;
		const base = probPass(game);
		game.rules.getTalentPassOdds = () => 0.65;
		const strongPassers = probPass(game);
		game.rules.getTalentPassOdds = () => 0.45;
		const weakPassers = probPass(game);
		assert.isAbove(strongPassers, base);
		assert.isBelow(weakPassers, base);
		assert.isBelow(strongPassers - weakPassers, 0.13);
	});

	test("passes less the closer to the goal line on first down", () => {
		const at = (scrimmage: number, toGo: number) => {
			const game = setUp(1, toGo);
			game.field.scrimmage = scrimmage;
			return probPass(game);
		};
		const goalLine = at(99, 1);
		const redZone = at(94, 6);
		const midfield = at(50, 10);
		assert.isBelow(goalLine, redZone);
		assert.isBelow(redZone, midfield);
		assert.closeTo(goalLine, 0.22, 0.12);
		assert.closeTo(midfield, 0.54, 0.12);
	});

	test("never returns more than certainty, whatever the pass factor", () => {
		const game = setUp(3, 10, { passFactor: 5 });
		assert.isAtMost(probPass(game), 1);
	});

	test("still goes all in when trailing late", () => {
		const game = setUp(1, 10);
		game.team[0].stat.ptsQtrs = [0, 0, 0, 10];
		game.team[1].stat.pts = 20;
		game.clockState.clock = 1;
		assert.strictEqual(probPass(game), DESPERATION_PASS_SHARES[1]);
	});

	describe("strategy clocks scale with the quarter length", () => {
		const REFERENCE_QUARTER_MINUTES = 15;

		for (const quarterLength of [5, 30]) {
			test(`all in window with ${quarterLength} minute quarters`, () => {
				const game = setUp(1, 10, { quarterLength });
				game.team[0].stat.ptsQtrs = [0, 0, 0, 10];
				game.team[1].stat.pts = 15;
				const windowMinutes = (2 * quarterLength) / REFERENCE_QUARTER_MINUTES;
				game.clockState.clock = windowMinutes - 0.05;
				const inWindow = probPass(game);
				assert.strictEqual(inWindow, DESPERATION_PASS_SHARES[0]);
				game.clockState.clock = windowMinutes + 0.05;
				assert.notStrictEqual(probPass(game), inWindow);
			});

			test(`table time phase with ${quarterLength} minute quarters`, () => {
				const game = setUp(4, 5, { quarterLength });
				const lateMinutes = quarterLength * LATE_PHASE_SHARE;
				game.clockState.clock = lateMinutes - 0.05;
				assert.strictEqual(timePhaseOf(game, 4), PHASE_FINAL_MINUTES);
				game.clockState.clock = lateMinutes * 0.5;
				assert.strictEqual(timePhaseOf(game, 4), PHASE_LATE_MIDDLE);
				game.clockState.clock = lateMinutes + 0.05;
				assert.strictEqual(timePhaseOf(game, 4), PHASE_LATE_GAME_OPEN);
			});
		}
	});
});

describe("seeded snaps near the goal lines", () => {
	const SNAPS = 400;
	const SEED = 31;
	const originalRandom = Math.random;

	type Recorded = { type: string; yds?: number };

	const setUp = (scrimmage: number) => {
		const game = makeGame();
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.field.down = 1;
		game.field.scrimmage = scrimmage;
		game.field.toGo = Math.min(10, 100 - scrimmage);
		game.rules.checkPenalties = () => false;
		game.rules.probFumble = () => 0;
		game.rules.probSack = () => 0;
		game.rules.probScramble = () => 0;
		return game;
	};

	const snap = (game: GameSim, play: () => unknown) => {
		game.currentPlay = new Play(game);
		const recorded: Recorded[] = [];
		const addEvent = game.currentPlay.addEvent.bind(game.currentPlay);
		game.currentPlay.addEvent = (event) => {
			recorded.push({
				type: event.type,
				yds: "yds" in event ? event.yds : undefined,
			});
			return addEvent(event);
		};
		play();
		return recorded;
	};

	const gains = (recorded: Recorded[], type: string) =>
		recorded.filter((e) => e.type === type).map((e) => e.yds!);

	beforeAll(() => {
		Math.random = makeSeededRandom(SEED);
	});

	afterAll(() => {
		Math.random = originalRandom;
	});

	test("a run from the 1 never gains more than a yard", () => {
		const game = setUp(99);
		game.rules.probInt = () => 0;
		const all = range(SNAPS).flatMap(() =>
			gains(
				snap(game, () => game.doRun()),
				"rus",
			),
		);
		assert.lengthOf(all, SNAPS);
		assert.isAtMost(Math.max(...all), 1);
	});

	test("a catch from the 5 never gains more than the distance to the goal", () => {
		const game = setUp(95);
		game.rules.probInt = () => 0;
		game.rules.probComplete = () => 1;
		const all = range(SNAPS).flatMap(() =>
			gains(
				snap(game, () => game.doPass()),
				"pssCmp",
			),
		);
		assert.lengthOf(all, SNAPS);
		assert.isAtMost(Math.max(...all), 5);
	});

	test("air yards never reach past the goal line or behind the own end zone", () => {
		const near = setUp(97);
		const far = setUp(2);
		const [qb] = near.playersOnField[0].QB ?? near.team[0].depth.QB;
		const [target] = near.team[0].depth.WR;
		for (let i = 0; i < SNAPS; i += 1) {
			assert.isAtMost(drawAirYds(near, qb!, target!), 3);
			assert.isAtLeast(drawAirYds(far, qb!, target!), -2);
		}
	});

	test("a completion rate stays at the stated probability whatever the interception rate", () => {
		const game = setUp(60);
		game.rules.probInt = () => 0.2;
		game.rules.probComplete = () => 0.6;
		const types = range(SNAPS * 5).flatMap(() =>
			snap(game, () => game.doPass()).map((e) => e.type),
		);
		const share = (type: string) =>
			types.filter((t) => t === type).length / (SNAPS * 5);
		assert.closeTo(share("int"), 0.2, 0.04);
		assert.closeTo(share("pssCmp"), 0.6, 0.05);
	});

	test("a ball carrier from the 1 is a touchdown and from the own 5 a safety is possible", () => {
		const game = setUp(99);
		game.currentPlay = new Play(game);
		assert.strictEqual(boundedYdsBallCarrier(game, 40), 1);
		const own = setUp(5);
		own.currentPlay = new Play(own);
		assert.strictEqual(boundedYdsBallCarrier(own, -40), -5);
	});

	test("scramble yards stay in the formula's bounds", () => {
		const game = setUp(60);
		const runner = game.team[0].depth.QB[0]!;
		for (let i = 0; i < SNAPS; i += 1) {
			const yds = scrambleYdsRaw(game, runner);
			assert.isAtLeast(yds, SCRAMBLE_MIN_YARDS);
			assert.isAtMost(yds, SCRAMBLE_MAX_YARDS + SCRAMBLE_MAX_BREAKAWAY_EXTRA);
		}
	});
});

describe("the pass state of the last seconds", () => {
	const lastSeconds = () => {
		const game = makeGame();
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.team[0].stat.ptsQtrs = [0, 0, 0, 0];
		game.team[0].stat.pts = 10;
		game.team[1].stat.pts = 16;
		game.clockState.clock = 10 / 60;
		return game;
	};

	test("a trailing offense throws with the state of the end of the game", async () => {
		const game = await lastSeconds();
		assert.notStrictEqual(currentPassStateEffect(game), NO_STATE_EFFECT);
	});

	test("a two point try has no state, because the NFL fit leaves tries out and the score already has the six points", async () => {
		const game = await lastSeconds();
		game.twoPointConversionTeam = game.field.o;
		assert.strictEqual(currentPassStateEffect(game), NO_STATE_EFFECT);
	});

	test("a pass with time on the clock has no state", async () => {
		const game = await lastSeconds();
		game.clockState.clock = 5;
		assert.strictEqual(currentPassStateEffect(game), NO_STATE_EFFECT);
	});
});

describe("an extreme roster", () => {
	const EXTREME_HIGH = 100;
	const EXTREME_LOW = 0.01;

	const withExtremeMatchup = (offense: number, defense: number) => {
		const game = makeGame();
		game.field.o = 0;
		game.field.d = 1;
		const qb = game.team[0].depth.QB[0]!;
		qb.compositeRating.avoidingSacks = offense;
		qb.compositeRating.passingVision = offense;
		qb.compositeRating.passingAccuracy = offense;
		game.composites = {
			offense: { ...NO_COMPOSITES.offense, passBlocking: offense },
			defense: {
				...NO_COMPOSITES.defense,
				passRushing: defense,
				passCoverage: defense,
			},
		};
		const defender = game.team[1].depth.CB[0]!;
		defender.compositeRating.passCoverage = defense;
		return { game, qb, defender };
	};

	test("cannot push the sack and interception chances past their caps", async () => {
		const { game, qb, defender } = await withExtremeMatchup(
			EXTREME_LOW,
			EXTREME_HIGH,
		);
		assert.strictEqual(game.rules.probSack(qb), MAX_SACK_PROB);
		assert.strictEqual(game.rules.probInt(qb, defender, 20), MAX_INT_PROB);
	});

	test("cannot take them below zero", async () => {
		const { game, qb, defender } = await withExtremeMatchup(
			EXTREME_HIGH,
			EXTREME_LOW,
		);
		assert.isAtLeast(game.rules.probSack(qb), 0);
		assert.isAtLeast(game.rules.probInt(qb, defender, 20), 0);
	});
});
