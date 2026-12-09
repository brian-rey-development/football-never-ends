import type { GameAttributesLeague } from "./types/gameAttributes.ts";
import type { Phase } from "./types/phase.ts";
import type { MeetingRecord } from "./meetingsTypes.ts";
export type ExecutiveArchetype =
	| "gambler"
	| "draftBuilder"
	| "accountant"
	| "traditionalist"
	| "opportunist";

export type ExecutiveBackground =
	| "collegeScouting"
	| "areaScout"
	| "nationalScout"
	| "proScouting"
	| "scoutingCoordinator"
	| "capologist"
	| "capAnalyst"
	| "contractNegotiator"
	| "teamAttorney"
	| "formerPlayer"
	| "formerQuarterback"
	| "formerLineman"
	| "formerLinebacker"
	| "formerDefensiveBack"
	| "analytics"
	| "dataScientist"
	| "researchDirector"
	| "footballAnalyst"
	| "assistantGm"
	| "playerPersonnel"
	| "footballOperations"
	| "positionCoach"
	| "assistantPersonnelDirector";

export type PositionGroup = "QB" | "OL" | "DL" | "LB" | "DB" | "SKILL" | "ST";

export type ExecutiveTraits = {
	version: 1;
	winNow: number;
	pickValue: number;
	riskTolerance: number;
	capDiscipline: number;
	activity: number;
	endowment: number;
	candor: number;
	positional: Record<PositionGroup, number>;
};

export type ExecutiveVoice = {
	sentenceParts: 1 | 2 | 3;
	formality: number;
	bluntness: number;
	tics: string[];
	ticRate: number;
};

// eventEid is the next free event eid when the mark was taken, so an event belongs at or after the mark when its eid is at least that. Marks without it compare by phase alone.
export type TenureMark = {
	season: number;
	phase: Phase;
	eventEid?: number;
};

export type TenureEndReason = "fired" | "retired";

// start is inclusive and end is exclusive, so a mark where one GM leaves and the next arrives belongs to the successor
export type ExecutiveTenure = {
	tid: number;
	start: TenureMark;
	end?: TenureMark;
	// Missing when the team stopped needing a GM, like a team the user took over
	endReason?: TenureEndReason;
	// The chance of being fired that the last season review gave a GM who stayed
	pressure?: number;
	// The first season a review judged this job on, so the seasons a league played before reviews existed are not held against its GM
	reviewedFrom?: number;
	// A head coach's working relationship with the GM above him, 0 to 1, moved each season by results and by whether the GM's arrivals fit his scheme
	rapport?: number;
	// The head coach a coordinator came with, so the pair leaves when that coach does
	hcEid?: number;
};

export type MemoryFollowUp = {
	weeksLeft: number;
	sent: { pid: number; ovr: number }[];
};

export type ExecutiveMemory = {
	kind:
		| "trade"
		| "rejectedOffer"
		| "injuredAfterTrade"
		| "outperformedAfterTrade"
		| "meeting";
	season: number;
	week: number;
	intensity: number;
	valence: number;
	pids: number[];
	dpids: number[];
	eventEid?: number;
	follow?: MemoryFollowUp;
	aftermath?: string;
	quoted?: true;
	meeting?: MeetingRecord;
};

export type QuoteOccasion =
	| "tradeCompleted"
	| "draftNight"
	| "tradeDeadline"
	| "seasonEnd"
	| "signing";

export type ExecutiveQuote = {
	season: number;
	week: number;
	occasion: QuoteOccasion;
	text: string;
	frameIds: string[];
	eventEid?: number;
};

type PersonBase = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	born: { year: number };
	tenures: ExecutiveTenure[];
	memories: ExecutiveMemory[];
	quotes: ExecutiveQuote[];
};

export type GmExecutive = PersonBase & {
	role: "gm";
	background: ExecutiveBackground;
	archetype: ExecutiveArchetype;
	traits: ExecutiveTraits;
	voice: ExecutiveVoice;
};

export type OwnerArchetype =
	| "championChaser"
	| "businessman"
	| "steward"
	| "meddler"
	| "familyOwner";

export type OwnerBackground =
	| "inheritance"
	| "finance"
	| "technology"
	| "realEstate"
	| "energy"
	| "retail"
	| "media"
	| "formerPlayer";

// 0 to 1 with 0.5 neutral, like ExecutiveTraits. ambition is how much winning now is expected, patience how long a losing run is tolerated, frugality how hard money is held back, involvement how much the owner overrides the people he hired.
export type OwnerTraits = {
	version: 1;
	ambition: number;
	patience: number;
	frugality: number;
	involvement: number;
};

export type OwnerExecutive = PersonBase & {
	role: "owner";
	background: OwnerBackground;
	archetype: OwnerArchetype;
	traits: OwnerTraits;
};

export type CoachArchetype =
	| "offensiveMind"
	| "defensiveMind"
	| "teacher"
	| "motivator"
	| "gameManager";

export type CoachBackground =
	| "offensiveCoordinator"
	| "defensiveCoordinator"
	| "collegeHeadCoach"
	| "positionCoach"
	| "specialTeams"
	| "formerPlayer";

export type OffenseScheme =
	| "westCoast"
	| "airRaid"
	| "spread"
	| "proStyle"
	| "powerRun";

export type DefenseScheme = "fourThree" | "threeFour" | "nickel";

export type CoachScheme = {
	offense: OffenseScheme;
	defense: DefenseScheme;
};

// Skills (development through preparation) are hidden like a player's true ratings and the rest are tendencies. aggressiveness is how often the coach goes for it on fourth down and youth how much the coach favors young players at equal grades.
export type CoachTraits = {
	version: 2;
	development: number;
	offense: number;
	defense: number;
	aggressiveness: number;
	youth: number;
	discipline: number;
	talentEvaluation: number;
	gameManagement: number;
	leadership: number;
	staffManagement: number;
	adaptability: number;
	preparation: number;
	errorTolerance: number;
	autonomy: number;
	orientation: number;
	flexibility: number;
};

// A college head coach job, kept beside the pro tenures because college programs have their own id space
export type CollegeStint = {
	ctid: number;
	program: string;
	startSeason: number;
	endSeason?: number;
	won: number;
	lost: number;
};

export type CoachExecutive = PersonBase & {
	role: "coach";
	background: CoachBackground;
	archetype: CoachArchetype;
	traits: CoachTraits;
	scheme: CoachScheme;
	collegeStints: CollegeStint[];
};

export type OcArchetype =
	| "passArchitect"
	| "runDesigner"
	| "quarterbackTutor"
	| "playCaller";

export type DcArchetype =
	| "pressureCaller"
	| "coverageTechnician"
	| "frontBuilder"
	| "teacher";

export type OcBackground =
	| "quarterbacksCoach"
	| "receiversCoach"
	| "runningBacksCoach"
	| "offensiveLineCoach"
	| "collegeCoordinator"
	| "formerPlayer";

export type DcBackground =
	| "defensiveLineCoach"
	| "linebackersCoach"
	| "defensiveBacksCoach"
	| "collegeCoordinator"
	| "formerPlayer";

// All skills, on the same 0 to 1 scale as CoachTraits
export type OcTraits = {
	version: 1;
	passingKnowledge: number;
	rushingKnowledge: number;
	qbDevelopment: number;
	playDesign: number;
	playCalling: number;
	personnelUtilization: number;
	adaptability: number;
};

// Skills, and blitzRate, which is a tendency
export type DcTraits = {
	version: 1;
	passRushKnowledge: number;
	coverageKnowledge: number;
	runDefenseKnowledge: number;
	playerDevelopment: number;
	playDesign: number;
	playCalling: number;
	personnelUtilization: number;
	adaptability: number;
	blitzRate: number;
};

export type OcExecutive = PersonBase & {
	role: "oc";
	background: OcBackground;
	archetype: OcArchetype;
	traits: OcTraits;
	scheme: OffenseScheme;
};

export type DcExecutive = PersonBase & {
	role: "dc";
	background: DcBackground;
	archetype: DcArchetype;
	traits: DcTraits;
	scheme: DefenseScheme;
};

export type CoordinatorExecutive = OcExecutive | DcExecutive;

export type Executive =
	| GmExecutive
	| OwnerExecutive
	| CoachExecutive
	| CoordinatorExecutive;
export type TrainingFocus =
	| "balanced"
	| "passing"
	| "rushing"
	| "blocking"
	| "passRush"
	| "runDefense"
	| "coverage"
	| "conditioning"
	| "kicking";

export type OwnerPlan = "contend" | "rebuild";

export type TrainingIntensity = "light" | "normal" | "hard";

export type TrainingPlan = {
	focus: TrainingFocus;
	intensity: TrainingIntensity;
};

// A plan the owner agreed to, covering the seasons from through through. Agreed before a regular season starts, it covers that season; agreed later, it starts with the next one.
export type OwnerPlanTerm = {
	direction: OwnerPlan;
	from: number;
	through: number;
};

// wins and youngStarts are counts, payroll is thousands of dollars, profit is millions of dollars like a team season's profit, and playoffRounds is rounds won with 0 meaning a playoff spot and -1 a missed postseason. Once judged, met says whether it was reached and actual holds the season's figure in the same unit. afterRebuild marks the playoff spot an owner asks for once an agreed rebuild ends.
type Judged = { met?: boolean; actual?: number };

export type OwnerObjective =
	| ({ kind: "wins"; target: number } & Judged)
	| ({ kind: "playoffRounds"; target: number; afterRebuild?: boolean } & Judged)
	| ({ kind: "payroll"; target: number } & Judged)
	| ({ kind: "profit"; target: number } & Judged)
	| ({ kind: "youngStarts"; target: number } & Judged)
	| { kind: "keepPlayer"; pid: number; name: string; met?: boolean };

// The stored form is plain JSON, so export, import and IndexedDB never rely
// on structured clone of Maps. Week entries older than the longest cooldown
// are dropped, because they no longer block or fade anything. The rotation
// order is kept whole, because it compares a frame with its peers by count
// of quotes, not by weeks, and it is bounded by the number of frames.
export type SerializedQuoteUsage = {
	version: 1;
	quotes: number;
	league: Record<string, number>;
	order: Record<string, number>;
	gm: Record<string, Record<string, number>>;
};
