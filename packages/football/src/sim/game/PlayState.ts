import type { OvertimeState } from "../fourthDownRules.ts";
import type { GameSimSettings, OvertimeType } from "./settings.ts";
import { type TeamNum } from "../../playByPlay.ts";
import type {
	DefenseComposites,
	OffenseComposites,
} from "../talentPassOdds.ts";

// Where the ball is and who has it, between plays
export type FieldState = {
	o: TeamNum;
	d: TeamNum;
	scrimmage: number;
	down: number;
	toGo: number;
};

// What the players on the field are worth across the line, fixed when the lineup is fielded and replaced as a whole by the next one, with the offense being the team that has the ball
export type PlayComposites = Readonly<{
	offense: Readonly<OffenseComposites>;
	defense: Readonly<DefenseComposites & { tackling: number }>;
}>;

export const NO_COMPOSITES: PlayComposites = {
	offense: { receiving: 0, rushing: 0, passBlocking: 0, runBlocking: 0 },
	defense: { passRushing: 0, runStopping: 0, passCoverage: 0, tackling: 0 },
};

export type ClockState = {
	// Minutes left in the period
	clock: number;
	isClockRunning: boolean;
	timeouts: [number, number];
	twoMinuteWarningHappened: boolean;
};

// The game state a play starts from and hands back when it is committed
export type PlayStateFields = {
	down: number;
	toGo: number;
	scrimmage: number;
	o: TeamNum;
	d: TeamNum;
	isClockRunning: boolean;
	awaitingKickoff: TeamNum | undefined;
	awaitingAfterSafety: boolean;
	awaitingAfterTouchdown: boolean;
	currentDrive: TeamNum | undefined;
	overtimeState: OvertimeState;
	overtimeType: OvertimeType;
	playUntimedPossession: boolean;
};

// The members of the game a play reads its starting state from and writes the committed state back to
export type PlayHostState = {
	readonly field: FieldState;
	readonly clockState: Pick<ClockState, "isClockRunning">;
	readonly settings: Pick<GameSimSettings, "overtimeType">;
	awaitingKickoff: TeamNum | undefined;
	awaitingAfterSafety: boolean;
	awaitingAfterTouchdown: boolean;
	currentDrive: TeamNum | undefined;
	overtimeState: OvertimeState;
	playUntimedPossession: boolean;
};

export const stateFieldsOf = (host: PlayHostState): PlayStateFields => ({
	...host.field,
	isClockRunning: host.clockState.isClockRunning,
	awaitingKickoff: host.awaitingKickoff,
	awaitingAfterSafety: host.awaitingAfterSafety,
	awaitingAfterTouchdown: host.awaitingAfterTouchdown,
	currentDrive: host.currentDrive,
	overtimeState: host.overtimeState,
	overtimeType: host.settings.overtimeType,
	playUntimedPossession: host.playUntimedPossession,
});

// overtimeType is a league setting, so it never goes back
export const applyState = (host: PlayHostState, state: State) => {
	const { field, clockState } = host;
	field.down = state.down;
	field.toGo = state.toGo;
	field.scrimmage = state.scrimmage;
	field.o = state.o;
	field.d = state.d;
	clockState.isClockRunning = state.isClockRunning;
	host.awaitingKickoff = state.awaitingKickoff;
	host.awaitingAfterSafety = state.awaitingAfterSafety;
	host.awaitingAfterTouchdown = state.awaitingAfterTouchdown;
	host.currentDrive = state.currentDrive;
	host.overtimeState = state.overtimeState;
	host.playUntimedPossession = state.playUntimedPossession;
};

export class State {
	down: PlayStateFields["down"];
	toGo: PlayStateFields["toGo"];
	scrimmage: PlayStateFields["scrimmage"];
	o: PlayStateFields["o"];
	d: PlayStateFields["d"];
	isClockRunning: PlayStateFields["isClockRunning"];
	awaitingKickoff: PlayStateFields["awaitingKickoff"];
	awaitingAfterSafety: PlayStateFields["awaitingAfterSafety"];
	awaitingAfterTouchdown: PlayStateFields["awaitingAfterTouchdown"];
	currentDrive: PlayStateFields["currentDrive"];
	overtimeState: PlayStateFields["overtimeState"];
	overtimeType: PlayStateFields["overtimeType"];
	playUntimedPossession: PlayStateFields["playUntimedPossession"];

	downIncremented: boolean;
	firstDownLine: number;
	madeLateFG: TeamNum | undefined;
	missedXP: TeamNum | undefined;
	numPossessionChanges: number;
	pts: [number, number];
	twoPointConversionTeam: TeamNum | undefined;
	turnoverOnDowns: boolean;

	constructor(
		fields: PlayStateFields,
		{
			downIncremented,
			firstDownLine,
			madeLateFG,
			missedXP,
			numPossessionChanges,
			pts,
			twoPointConversionTeam,
			turnoverOnDowns,
		}: {
			downIncremented: boolean;
			firstDownLine: number | undefined;
			madeLateFG: TeamNum | undefined;
			missedXP: TeamNum | undefined;
			numPossessionChanges: number;
			pts: [number, number];
			twoPointConversionTeam: TeamNum | undefined;
			turnoverOnDowns: boolean;
		},
	) {
		this.down = fields.down;
		this.toGo = fields.toGo;
		this.scrimmage = fields.scrimmage;
		this.o = fields.o;
		this.d = fields.d;
		this.isClockRunning = fields.isClockRunning;
		this.awaitingKickoff = fields.awaitingKickoff;
		this.awaitingAfterSafety = fields.awaitingAfterSafety;
		this.awaitingAfterTouchdown = fields.awaitingAfterTouchdown;
		this.currentDrive = fields.currentDrive;
		this.overtimeState = fields.overtimeState;
		this.overtimeType = fields.overtimeType;
		this.playUntimedPossession = fields.playUntimedPossession;

		this.downIncremented = downIncremented;
		this.firstDownLine = firstDownLine ?? this.scrimmage + this.toGo;
		this.madeLateFG = madeLateFG;
		this.missedXP = missedXP;
		this.numPossessionChanges = numPossessionChanges;
		this.pts = pts;
		this.twoPointConversionTeam = twoPointConversionTeam;
		this.turnoverOnDowns = turnoverOnDowns;
	}

	clone() {
		return new State(this, {
			downIncremented: this.downIncremented,
			firstDownLine: this.firstDownLine,
			madeLateFG: this.madeLateFG,
			missedXP: this.missedXP,
			numPossessionChanges: this.numPossessionChanges,
			pts: [...this.pts],
			twoPointConversionTeam: this.twoPointConversionTeam,
			turnoverOnDowns: this.turnoverOnDowns,
		});
	}

	incrementDown() {
		if (!this.downIncremented) {
			this.down += 1;
			this.downIncremented = true;
		}
	}

	newFirstDown() {
		this.down = 1;
		this.toGo = Math.min(10, 100 - this.scrimmage);
		this.firstDownLine = this.scrimmage + this.toGo;
	}

	possessionChange() {
		if (this.overtimeState === "firstPossession") {
			this.overtimeState = "secondPossession";
		} else if (this.overtimeState === "secondPossession") {
			this.overtimeState = "bothTeamsPossessed";
		}

		this.scrimmage = 100 - this.scrimmage;
		this.o = this.o === 1 ? 0 : 1;
		this.d = this.o === 1 ? 0 : 1;
		this.newFirstDown();
		this.isClockRunning = false;

		this.numPossessionChanges += 1;
	}
}
