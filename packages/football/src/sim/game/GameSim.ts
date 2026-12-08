import { doResolvedPass } from "./resolvedPass.ts";
import { doResolvedRun } from "./resolvedRun.ts";
import type { PlayResolver } from "./resolver.ts";
import { type Rng } from "@fne/kernel";
import { OVERTIME_TIMEOUTS, STARTING_NUM_TIMEOUTS } from "../../constants.ts";
import type { TeamNum } from "../../playByPlay.ts";
import {
	chaseCell,
	clockPhase,
	isClockKeeper,
	isHurryUp,
	type ChaseCell,
	type ClockSituation,
} from "../clockRules.ts";
import type { OvertimeState } from "../fourthDownRules.ts";
import { hurryUpStaysRunning } from "../hurryUp.ts";
import { LngTracker } from "../LngTracker.ts";
import type { PlayerGameSim, PlayersOnField, TeamGameSim } from "../types.ts";
import { finishAdvancedStats, gameInfo, valueSnap } from "./advancedCredit.ts";
import {
	checkTwoMinuteWarning,
	clockRunoffAfterPlay,
	clockSituation,
	clockStoppedAfter,
	logTimeouts,
	maybeCallTimeout,
	timeoutSnap,
	type TimeoutPlay,
	type TimeoutSnap,
} from "./clock.ts";
import type {
	ClockState,
	FieldState,
	GameRules,
	LineupPlayType,
} from "./host.ts";
import { initInjuryRates } from "./injuryRate.ts";
import { homeCourtAdvantage, updatePlayersOnField } from "./lineup.ts";
import { doPass } from "./pass.ts";
import {
	isFirstPeriodAfterHalftime,
	kickoffAfterEndOfPeriod,
	overtimeStartsWithKickoff,
} from "./periods.ts";
import { Play } from "./Play.ts";
import { NO_COMPOSITES, type PlayComposites } from "./PlayState.ts";
import {
	SCRIMMAGE_EXTRA_POINT,
	SCRIMMAGE_KICKOFF,
	SCRIMMAGE_TWO_POINT_CONVERSION,
} from "./constants.ts";
import { PlayByPlayLogger } from "./PlayByPlayLogger.ts";
import { getPlayType } from "./playCalling.ts";
import {
	callPointOf,
	orderOf,
	type CallAnswer,
	type CallPoint,
	type Coached,
	type Order,
} from "./coaching.ts";
import { runPlay, type PlayCall } from "./plays.ts";
import { defaultRules } from "./rules.ts";
import { doRun } from "./run.ts";
import type { GameSimSettings } from "./settings.ts";
import { runShootout } from "./shootout.ts";
import { doShootoutShot } from "./specialTeams/fieldGoal.ts";
import { recordStat } from "./stats.ts";
import { creditOf, detailOf, PlayValuer } from "./valuation.ts";
import { injuries, updatePlayingTime } from "./wear.ts";

const COIN_FLIP = 0.5;

const isScrimmagePlayType = (playType: string) =>
	playType === "pass" || playType === "run" || playType === "kneel";

const isTry = (playType: PlayCall) =>
	playType === "extraPoint" || playType === "twoPointConversion";

const startsDrive = (playType: PlayCall) =>
	playType !== "kickoff" && playType !== "onsideKick" && !isTry(playType);

const TRY_SCRIMMAGE: Partial<Record<PlayCall, number>> = {
	extraPoint: SCRIMMAGE_EXTRA_POINT,
	twoPointConversion: SCRIMMAGE_TWO_POINT_CONVERSION,
};

// What the game yields to its coach and what it hears back
type Coaching<Result> = Generator<CallPoint, Result, CallAnswer | undefined>;

// Told after every play whether the clock stopped, which only the sim knows, so the calibration bench can label its snaps
export type PlayObserver = (play: {
	playType: PlayCall;
	clockStopped: boolean;
}) => void;

type GameSimOptions = {
	gid: number;
	day?: number;
	teams: [TeamGameSim, TeamGameSim];
	doPlayByPlay: boolean;
	homeCourtFactor: number;
	neutralSite: boolean;
	allStarGame: boolean;
	baseInjuryRate: number;
	settings: GameSimSettings;
	rng: Rng;
	rules?: Partial<GameRules>;
	onPlay?: PlayObserver;
	resolver?: PlayResolver;
	coached?: Coached;
};

// Plays one game. The game state lives here and every rule lives in a module that reads and writes it, so this class only runs the periods and the plays in order
export class GameSim {
	private readonly resolver: PlayResolver | undefined;
	private readonly coached: Coached | undefined;
	// What the next play was told to do, when a coach was there to tell it
	order: Order | undefined;
	readonly id: number;
	readonly day: number | undefined;
	readonly allStarGame: boolean;
	readonly baseInjuryRate: number;
	readonly neutralSite: boolean;
	readonly settings: GameSimSettings;
	readonly rng: Rng;
	readonly rules: GameRules;
	readonly playByPlay: PlayByPlayLogger;
	readonly lngTracker = new LngTracker();
	readonly valuer: PlayValuer;
	private readonly onPlay: PlayObserver | undefined;
	team: [TeamGameSim, TeamGameSim];
	playersOnField: [PlayersOnField, PlayersOnField] = [{}, {}];
	// Home court advantage multiplier applied to each team's composite ratings, kept so reference players are scaled the same way
	compositeScale: [number, number] = [1, 1];
	composites: PlayComposites = NO_COMPOSITES;
	overtimes = 0;
	shootout = false;
	/**
	 * "initialKickoff" -> (right after kickoff) "firstPossession" -> (after next call to possessionChange) -> "secondPossession" -> (after next call to possessionChange) -> "bothTeamPossessed" -> (based on conditions below) "over"
	 * - "initialKickoff", "firstPossession": when touchdown or safety is scored, set state to "over"
	 * - "secondPossession": when any points are scored, if scoring team is winning, set state to "over"
	 * - "bothTeamsPossessed": after each play, if (!this.awaitingAfterTouchdown or point differential is more than 2) then end game if score is not equal, set state to "over"
	 */
	overtimeState: OvertimeState;
	readonly field: FieldState = {
		o: 0,
		d: 1,
		scrimmage: SCRIMMAGE_KICKOFF,
		down: 1,
		toGo: 10,
	};
	readonly clockState: ClockState;
	awaitingAfterTouchdown = false;
	awaitingAfterSafety = false;
	// For drive-based team stats such as "drives" and "totStartYds". Two turnovers on the same play is not a new drive, but recovering a fumbled punt or an onside kick is. Undefined where it will be a new drive for either team (after a kickoff or punt), not where it will be one only for the other team (a fumble or interception).
	currentDrive: TeamNum | undefined;
	awaitingKickoff: TeamNum | undefined;
	lastHalfAwaitingKickoff: TeamNum;
	currentPlay: Play;
	// For penalties at the end of a half
	playUntimedPossession = false;
	twoPointConversionTeam: TeamNum | undefined;

	constructor({
		gid,
		day,
		teams,
		doPlayByPlay,
		homeCourtFactor,
		neutralSite,
		allStarGame,
		baseInjuryRate,
		settings,
		rng,
		rules,
		onPlay,
		resolver,
		coached,
	}: GameSimOptions) {
		this.id = gid;
		this.day = day;
		this.allStarGame = allStarGame;
		this.baseInjuryRate = baseInjuryRate;
		this.neutralSite = neutralSite;
		this.settings = settings;
		this.rng = rng;
		this.rules = { ...defaultRules(this), ...rules };
		this.onPlay = onPlay;
		this.resolver = resolver;
		this.coached = coached;
		this.clockState = {
			clock: settings.quarterLength,
			isClockRunning: false,
			timeouts: [STARTING_NUM_TIMEOUTS, STARTING_NUM_TIMEOUTS],
			twoMinuteWarningHappened: false,
		};
		this.playByPlay = new PlayByPlayLogger(doPlayByPlay);
		// If a team plays twice in a day, this needs to be a deep copy
		this.team = teams;
		initInjuryRates(this.team, this.baseInjuryRate);
		this.recordStarters();
		this.valuer = new PlayValuer(gameInfo(this));
		this.awaitingKickoff = this.rng() < COIN_FLIP ? 0 : 1;
		this.field.d = this.awaitingKickoff;
		this.field.o = this.awaitingKickoff === 0 ? 1 : 0;
		this.lastHalfAwaitingKickoff = this.awaitingKickoff;
		this.currentPlay = new Play(this);
		if (!neutralSite) {
			homeCourtAdvantage(this, homeCourtFactor);
		}
	}

	// Records "gs" for the starters of both teams
	private recordStarters() {
		this.field.o = 0;
		this.field.d = 1;
		this.updatePlayersOnField("starters");
		this.field.o = 1;
		this.field.d = 0;
		this.updatePlayersOnField("starters");
	}

	run() {
		const game = this.play();
		let step = game.next();
		while (!step.done) {
			step = game.next();
		}
		return step.value;
	}

	// The same game, one step at a time, so a coach can be asked between plays
	*play() {
		yield* this.simRegulation();
		while (
			this.needsOvertime() &&
			this.overtimes < this.settings.maxOvertimes
		) {
			yield* this.simOvertime();
		}
		this.doShootout();
		this.endGame();
		return this.result();
	}

	private endGame() {
		this.rules.recordValuedPlay(
			this.valuer.end(
				[this.team[0].stat.pts, this.team[1].stat.pts],
				this.shootoutScore(),
			),
		);
		this.finishAdvancedStats();
		this.playByPlay.logEvent({
			type: "gameOver",
			clock: this.clockState.clock,
		});
	}

	// A coached game is read while it waits for a call, not only when it ends
	result() {
		return {
			gid: this.id,
			day: this.day,
			overtimes: this.overtimes,
			team: this.team,
			playByPlay: this.playByPlay.getPlayByPlay(),
			neutralSite: this.neutralSite,
			scoringSummary: this.playByPlay.finalScoringSummary(),
			matchSummary: this.valuer.summary(),
		};
	}

	// A tie, or a lead the trailing team still gets a possession to answer, like a field goal on the first overtime possession
	private needsOvertime() {
		return (
			this.team[0].stat.pts === this.team[1].stat.pts ||
			(this.overtimeState !== undefined && this.overtimeState !== "over")
		);
	}

	private shootoutScore(): [number, number] | undefined {
		const [home, away] = [this.team[0].stat.sPts, this.team[1].stat.sPts];
		return home === undefined || away === undefined ? undefined : [home, away];
	}

	private startShootout() {
		this.shootout = true;
		// So fast-forward to end of period stops before the shootout
		this.clockState.clock = 1;
		for (const t of this.team) {
			t.stat.sPts = 0;
			t.stat.sAtt = 0;
		}
		this.playByPlay.logEvent({
			type: "shootoutStart",
			rounds: this.settings.shootoutRounds,
			clock: this.clockState.clock,
		});
	}

	private needsShootout() {
		return (
			this.settings.shootoutRounds > 0 &&
			this.team[0].stat.pts === this.team[1].stat.pts
		);
	}

	private doShootout() {
		if (!this.needsShootout()) {
			return;
		}
		this.startShootout();
		runShootout({
			rounds: this.settings.shootoutRounds,
			getSPts: () => this.shootoutScore() ?? [0, 0],
			onTie: () => {
				this.playByPlay.logEvent({
					type: "shootoutTie",
					clock: this.clockState.clock,
				});
			},
			shoot: (t) => {
				doShootoutShot(this, t);
			},
		});
	}

	private *playOutPeriod(): Coaching<void> {
		while (
			(this.clockState.clock > 0 ||
				this.awaitingAfterTouchdown ||
				this.playUntimedPossession) &&
			this.overtimeState !== "over"
		) {
			yield* this.askCoach();
			this.simPlay();
		}
	}

	// The play is drawn before the coach is asked, which is what the coordinator suggests, and a game with no coach draws it where it always did
	private *askCoach(): Coaching<void> {
		if (!this.coached) {
			return;
		}
		const suggested = this.getPlayType();
		const point = callPointOf(this, this.coached, suggested);
		const answer = point && (yield point);
		this.order = orderOf(point, answer, suggested);
	}

	private resetTimeouts(timeouts: number) {
		this.clockState.timeouts = [timeouts, timeouts];
		logTimeouts(this);
		this.clockState.twoMinuteWarningHappened = false;
	}

	private *simRegulation() {
		for (let quarter = 1; ; quarter += 1) {
			yield* this.playOutPeriod();
			if (isFirstPeriodAfterHalftime(this, quarter + 1)) {
				this.resetTimeouts(STARTING_NUM_TIMEOUTS);
				this.startKickoffPossession();
			} else if (quarter === this.settings.numPeriods) {
				return;
			}
			this.team[0].stat.ptsQtrs.push(0);
			this.team[1].stat.ptsQtrs.push(0);
			this.clockState.clock = this.settings.quarterLength;
			this.playByPlay.logEvent({
				type: "quarter",
				clock: this.clockState.clock,
				quarter: quarter + 1,
				startsWithKickoff: kickoffAfterEndOfPeriod(this, quarter),
			});
		}
	}

	private *simOvertime() {
		this.clockState.clock = this.settings.overtimeLength;
		this.overtimes += 1;
		this.overtimeState ??= "initialKickoff";
		this.team[0].stat.ptsQtrs.push(0);
		this.team[1].stat.ptsQtrs.push(0);
		const startsWithKickoff = overtimeStartsWithKickoff(this, this.overtimes);
		if (startsWithKickoff) {
			this.resetTimeouts(OVERTIME_TIMEOUTS);
		}
		this.playByPlay.logEvent({
			type: "overtime",
			clock: this.clockState.clock,
			overtimes: this.overtimes,
			startsWithKickoff,
		});
		if (startsWithKickoff) {
			this.kickOffOvertime();
		}
		yield* this.playOutPeriod();
	}

	// Coin flip in the first overtime, then they alternate like halves
	private kickOffOvertime() {
		if (this.overtimes === 1) {
			this.lastHalfAwaitingKickoff = this.rng() < COIN_FLIP ? 0 : 1;
		}
		this.startKickoffPossession();
	}

	// The team that received the last opening kickoff kicks this one
	private startKickoffPossession() {
		this.field.d = this.lastHalfAwaitingKickoff === 0 ? 1 : 0;
		this.field.o = this.lastHalfAwaitingKickoff;
		this.awaitingKickoff = this.field.d;
		this.lastHalfAwaitingKickoff = this.field.d;
		this.field.scrimmage = SCRIMMAGE_KICKOFF;
	}

	simPlay() {
		// Reset before calling Play, so Play can set to true if necessary for the next play
		this.playUntimedPossession = false;
		const playType = this.order?.playType ?? this.getPlayType();
		const situation = this.clockSituation();
		const scrimmagePlay = isScrimmagePlayType(playType);
		const snap = scrimmagePlay ? this.timeoutSnap(situation) : undefined;
		const hurry = isHurryUp(situation);
		const keeper = scrimmagePlay && isClockKeeper(situation);
		const chase = scrimmagePlay ? chaseCell(situation) : undefined;
		this.startPlay(playType, situation, keeper);
		const dt = Math.min(runPlay(this, playType) / 60, this.clockState.clock);
		const quarter = this.team[0].stat.ptsQtrs.length;
		// Run the clock for the play before committing it, so anything that happens after the play (penalties, timeouts, etc.) is logged at the time the play ended
		this.clockState.clock -= dt;
		this.commitPlay(playType, quarter);
		this.order = undefined;
		this.afterPlay({ playType, quarter, dt, snap, hurry, keeper, chase });
	}

	private startPlay(
		playType: PlayCall,
		situation: ClockSituation,
		keeper: boolean,
	) {
		const tryScrimmage = TRY_SCRIMMAGE[playType];
		// Set before creating the Play so it starts from the spot of the try
		if (tryScrimmage !== undefined) {
			this.field.scrimmage = tryScrimmage;
			this.field.down = 1;
			this.field.toGo = 100 - this.field.scrimmage;
		}
		this.currentPlay = new Play(this, clockPhase(situation), keeper);
		this.logSnap();
		this.rules.recordValuedPlay(this.valuer.snap(valueSnap(this)));
		// Drive stats are tracked here rather than in Play, because only here is the play type known
		if (
			this.field.o !== this.currentDrive &&
			this.field.down === 1 &&
			startsDrive(playType)
		) {
			this.currentPlay.addEvent({ type: "newDrive" });
		}
	}

	private logSnap() {
		this.playByPlay.logClock({
			awaitingKickoff: this.awaitingKickoff,
			awaitingAfterTouchdown: this.awaitingAfterTouchdown,
			clock: this.clockState.clock,
			down: this.field.down,
			quarter: this.team[0].stat.ptsQtrs.length,
			scoreDiff:
				this.team[this.field.o].stat.pts - this.team[this.field.d].stat.pts,
			scrimmage: this.field.scrimmage,
			t: this.field.o,
			toGo: this.field.toGo,
		});
	}

	private commitPlay(playType: PlayCall, quarter: number) {
		const timeExpiredAtEndOfHalf =
			this.clockState.clock <= 0 && kickoffAfterEndOfPeriod(this, quarter);
		this.currentPlay.commit(timeExpiredAtEndOfHalf);
		this.valuer.credit(creditOf(this.currentPlay, isTry(playType)));
		this.valuer.describe(detailOf(this.currentPlay));
		this.playByPlay.setClockForScores(this.clockState.clock);
		this.updateOvertimeState();
	}

	private afterPlay({
		playType,
		quarter,
		dt,
		snap,
		hurry,
		keeper,
		chase,
	}: {
		playType: PlayCall;
		quarter: number;
		dt: number;
		snap: TimeoutSnap | undefined;
		hurry: boolean;
		keeper: boolean;
		chase: ChaseCell | undefined;
	}) {
		if (this.clockState.isClockRunning && hurry) {
			this.clockState.isClockRunning = hurryUpStaysRunning(
				playType === "run",
				this.rng,
			);
		}
		const stopped = clockStoppedAfter(this, playType);
		const runoff = this.rules.drawRunoff(playType, hurry, keeper, chase);
		this.onPlay?.({ playType, clockStopped: stopped });
		const kneel = playType === "kneel";
		const play: TimeoutPlay = { stopped, dt, kneel, runoff };
		const credited = snap ? dt - this.maybeCallTimeout(snap, play) : dt;
		// After the timeout, because a kneel that a timeout follows gets its time back and can leave the clock above the warning, which then has not been reached
		checkTwoMinuteWarning(this, quarter);
		const dtClockRunning = clockRunoffAfterPlay(this, quarter, runoff);
		this.clockState.clock -= dtClockRunning;
		updatePlayingTime(this, credited + dtClockRunning);
		if (!kneel) {
			this.injuries();
		}
	}

	private updateOvertimeState() {
		const tied = this.team[0].stat.pts === this.team[1].stat.pts;
		const margin = Math.abs(this.team[0].stat.pts - this.team[1].stat.pts);
		const suddenDeath =
			this.overtimeState !== undefined &&
			this.settings.overtimeType === "suddenDeath";
		const bothPossessed =
			this.overtimeState === "bothTeamsPossessed" &&
			(!this.awaitingAfterTouchdown || margin > 2);
		if (!tied && (suddenDeath || bothPossessed)) {
			this.overtimeState = "over";
		}
	}

	// The members below are the ones the engine modules call through the game
	getPlayType() {
		return getPlayType(this);
	}

	clockSituation(): ClockSituation {
		return clockSituation(this);
	}

	updatePlayersOnField(playType: LineupPlayType) {
		updatePlayersOnField(this, playType);
	}

	recordStat(
		t: TeamNum,
		p: PlayerGameSim | undefined,
		s: string,
		amt: number = 1,
		remove?: boolean,
	) {
		recordStat(this, t, p, s, amt, remove);
	}

	doPass() {
		const { resolver } = this;
		return resolver ? doResolvedPass(this, resolver) : doPass(this);
	}

	doRun(qbScramble?: boolean) {
		const { resolver } = this;
		return resolver && !qbScramble
			? doResolvedRun(this, resolver)
			: doRun(this, qbScramble);
	}

	finishAdvancedStats() {
		finishAdvancedStats(this);
	}

	injuries() {
		injuries(this);
	}

	timeoutSnap(situation?: ClockSituation) {
		return timeoutSnap(this, situation);
	}

	maybeCallTimeout(snap: TimeoutSnap, play: TimeoutPlay) {
		return maybeCallTimeout(this, snap, play);
	}
}
