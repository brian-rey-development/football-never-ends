type Role = "qb" | "ol" | "rb" | "te" | "wr" | "dl" | "lb" | "db";

// dx is yards from the line of scrimmage toward the offense's goal, y is 0 to 1 across the field from the offense's left
export type Spot = { role: Role; dx: number; y: number };

const PLAYERS = 11;
const SKILL_SPOTS = 5;
const CENTER = 0.5;
const OL_GAP = 0.045;
const OL_COUNT = 5;
const TE_SPOTS = [0.635, 0.365, 0.68];
const WR_SPOTS = [0.08, 0.92, 0.24, 0.76, 0.32];
const OUTSIDE_WRS = 2;
const DL_GAP = 0.065;
const LB_GAP = 0.12;
const CORNER_SPOTS = [0.08, 0.92];
const SAFETY_SPOTS = [0.33, 0.67];
const SINGLE_SAFETY = [CENTER];
const NICKEL_SPOTS = [0.24, 0.76, CENTER];
// Both lines sit a little off the ball so the two fronts read apart at broadcast scale
const LINE_DEPTH = -1.6;
const OFF_LINE = -2.6;
const MAX_BACKS = 3;
const MAX_TIGHT_ENDS = 3;
const DEFAULT_OFFENSE = "11";
const DEFAULT_DEFENSE: [number, number, number] = [4, 2, 5];

const row = (role: Role, dx: number, n: number, gap: number): Spot[] =>
	Array.from({ length: n }, (_, i) => ({
		role,
		dx,
		y: CENTER + (i - (n - 1) / 2) * gap,
	}));

const at = (role: Role, dx: number, ys: readonly number[]): Spot[] =>
	ys.map((y) => ({ role, dx, y }));

const parseOffense = (key: string | undefined) => {
	const valid = key && /^\d\d$/.test(key) ? key : DEFAULT_OFFENSE;
	const rb = Number(valid[0]);
	const te = Number(valid[1]);
	return rb + te > SKILL_SPOTS || rb > MAX_BACKS || te > MAX_TIGHT_ENDS
		? { rb: 1, te: 1 }
		: { rb, te };
};

const backfield = (rb: number): Spot[] => {
	if (rb <= 1) {
		return [
			{ role: "qb", dx: -5, y: CENTER },
			...at("rb", -5.2, rb === 1 ? [0.57] : []),
		];
	}
	return [
		{ role: "qb", dx: -1.6, y: CENTER },
		{ role: "rb", dx: -4.5, y: CENTER },
		{ role: "rb", dx: -7, y: CENTER },
		...at("rb", -4.5, rb > 2 ? [0.42] : []),
	];
};

const receivers = (te: number, wr: number): Spot[] => [
	...TE_SPOTS.slice(0, te).map((y, i) => ({
		role: "te" as const,
		dx: i < 2 ? LINE_DEPTH : OFF_LINE,
		y,
	})),
	...WR_SPOTS.slice(0, wr).map((y, i) => ({
		role: "wr" as const,
		dx: i < OUTSIDE_WRS ? LINE_DEPTH : OFF_LINE,
		y,
	})),
];

export const offenseSpots = (key: string | undefined): Spot[] => {
	const { rb, te } = parseOffense(key);
	return [
		...row("ol", LINE_DEPTH, OL_COUNT, OL_GAP),
		...backfield(rb),
		...receivers(te, SKILL_SPOTS - rb - te),
	];
};

const parseDefense = (key: string | undefined): [number, number, number] => {
	const parts = (key ?? "").split("-").map(Number);
	const valid =
		parts.length === 3 &&
		parts.every((n) => Number.isInteger(n) && n >= 0) &&
		parts.reduce((a, b) => a + b, 0) === PLAYERS;
	return valid ? (parts as [number, number, number]) : DEFAULT_DEFENSE;
};

const secondary = (db: number): Spot[] => {
	const corners = CORNER_SPOTS.slice(0, db);
	const safeties = db >= 4 ? SAFETY_SPOTS : db === 3 ? SINGLE_SAFETY : [];
	const extra = NICKEL_SPOTS.slice(0, Math.max(0, db - 4));
	return [
		...at("db", 7.5, corners),
		...at("db", 13, safeties),
		...at("db", 6, extra),
	];
};

export const defenseSpots = (key: string | undefined): Spot[] => {
	const [dl, lb, db] = parseDefense(key);
	return [
		...row("dl", -LINE_DEPTH, dl, DL_GAP),
		...row("lb", 5.5, lb, LB_GAP),
		...secondary(db),
	];
};
