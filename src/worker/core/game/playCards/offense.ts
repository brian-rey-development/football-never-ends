import {
	FNAME,
	FORMS,
	routeRel,
	type FormId,
	type PlaybookEntry,
} from "@fne/field";
import type {
	ArtLine,
	ArtPoint,
	CardGroup,
	PlayArt,
	PlayCard,
} from "../../../../common/liveCall.ts";

type PassPlay = Extract<PlaybookEntry, { kind: "pass" }>;
type RunPlay = Extract<PlaybookEntry, { kind: "run" }>;

// Formation slots are the quarterback, the back, four receivers and then the line
const BACK = 1;
const TIGHT_END = 5;
const LINE = [6, 7, 8, 9, 10];
const TOP_YARD = 24;
const SIDELINE = 25.5;
const CARRY_YARDS = 5;

const spots = (form: FormId): ArtPoint[] =>
	FORMS[form].p.slice(0, 11).map(([fwd, lat]) => [fwd, lat]);

const inside = ([fwd, lat]: ArtPoint): ArtPoint => [
	fwd,
	Math.max(-SIDELINE, Math.min(SIDELINE, lat)),
];

// A route that runs off the top of the card stops where it leaves it
const cutAtTop = (points: ArtPoint[]): ArtPoint[] => {
	const over = points.findIndex(([fwd]) => fwd > TOP_YARD);
	if (over < 1) {
		return points;
	}
	const [a, b] = [points[over - 1]!, points[over]!];
	const share = (TOP_YARD - a[0]) / (b[0] - a[0]);
	return [...points.slice(0, over), [TOP_YARD, a[1] + (b[1] - a[1]) * share]];
};

const carriedOn = (points: ArtPoint[]): ArtPoint[] => {
	const [a, b] = [points.at(-2)!, points.at(-1)!];
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const length = Math.hypot(dx, dy) || 1;
	return [
		...points,
		[
			Math.min(TOP_YARD, b[0] + (dx / length) * CARRY_YARDS),
			b[1] + (dy / length) * CARRY_YARDS,
		],
	];
};

const routeKeys = (form: FormId) =>
	({ 2: "X", 3: "Z", 4: FORMS[form].fb ? "F" : "S", 5: "Y", 1: "H" }) as const;

const routeOf = (play: PassPlay, slot: number): ArtLine | undefined => {
	const keys: Partial<Record<number, keyof PassPlay["routes"]>> = routeKeys(
		play.form,
	);
	const spec = keys[slot] && play.routes[keys[slot]];
	if (!spec) {
		return undefined;
	}
	const from = spots(play.form)[slot]!;
	const run = routeRel(spec[0], from[0], from[1], spec[2], spec[1] || 0);
	const cut = cutAtTop([from, ...(run.pts as ArtPoint[])]);
	const goesOn = run.cont && cut.at(-1)![0] < TOP_YARD - 0.5;
	return {
		role: slot === BACK ? "back" : "route",
		points: (goesOn ? carriedOn(cut) : cut).map(inside),
	};
};

const playFake = (form: FormId): ArtLine => {
	const at = spots(form);
	const side = at[TIGHT_END]![1] >= 0 ? 1 : -1;
	return {
		role: "fake",
		points: [at[BACK]!, [-3, side * 0.9], [-0.8, side * 2.2]],
	};
};

const passArt = (play: PassPlay) => {
	const at = spots(play.form);
	const routes = [BACK, 2, 3, 4, TIGHT_END].flatMap((slot) => {
		const route = routeOf(play, slot);
		return route ? [{ slot, route }] : [];
	});
	const routed = new Set(routes.map((r) => r.slot));
	const stays = (slot: number) =>
		!routed.has(slot) &&
		!(slot === BACK && play.pa) &&
		(slot >= TIGHT_END || slot === BACK || FORMS[play.form].fb);
	return {
		lines: [
			...routes.map((r) => r.route),
			...(play.pa ? [playFake(play.form)] : []),
		],
		blockers: [...LINE, TIGHT_END, 4, BACK].filter(stays).map((s) => at[s]!),
	};
};

const HOLES = { inside: 1, tackle: 4.6, sneak: 0.4, outside: 9.5 };

// Where the back takes the handoff
const meshOf = (play: RunPlay, hole: number): ArtPoint => {
	if (FORMS[play.form].gun) {
		return [-4.4, 0.4];
	}
	return play.run.toss ? [-5.2, hole * 0.55] : [-3, play.run.s * 0.9];
};

const runArt = (play: RunPlay) => {
	const at = spots(play.form);
	const { k, s } = play.run;
	const hole = (HOLES[k as keyof typeof HOLES] ?? HOLES.outside) * s;
	const sneak = k === "sneak";
	const blockers = [...LINE, TIGHT_END, ...(FORMS[play.form].fb ? [4] : [])];
	const points: ArtPoint[] = [
		at[sneak ? 0 : BACK]!,
		...(sneak ? [] : [meshOf(play, hole)]),
		[0.6, hole],
		[8, hole * 1.12],
	];
	return {
		lines: [{ role: "run" as const, points }],
		blockers: blockers.map((slot) => at[slot]!),
	};
};

const artOf = (play: PlaybookEntry): PlayArt => ({
	own: spots(play.form),
	other: [],
	zones: [],
	...(play.kind === "pass" ? passArt(play) : runArt(play)),
});

const groupOf = (play: PlaybookEntry): CardGroup =>
	play.kind === "run" ? "run" : play.depth;

export const offenseCard = (play: PlaybookEntry): PlayCard => ({
	id: play.id,
	name: play.name,
	group: groupOf(play),
	playType: play.kind,
	formation: FNAME[play.form],
	playAction: play.kind === "pass" && play.pa === true,
	art: artOf(play),
});
