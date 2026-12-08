import type {
	DCalls,
	FormNames,
	FormsTable,
	FwdLat,
	Playbook,
	RouteName,
	RouteRel,
} from "../types.ts";

/* Offensive formations as [forward, lateral] from the ball. Slots: QB RB X Z S/FB TE LT LG C RG RT */
const OLP: FwdLat[] = [
	[-0.75, -3.2],
	[-0.6, -1.6],
	[-0.5, 0],
	[-0.6, 1.6],
	[-0.75, 3.2],
];
export const FORMS: FormsTable = {
	single: {
		gun: false,
		fb: false,
		p: (
			[
				[-1.15, 0],
				[-6.6, 0],
				[-0.5, -19],
				[-1.3, 19],
				[-1.3, -11],
				[-0.65, 5.2],
			] as FwdLat[]
		).concat(OLP),
	},
	gun: {
		gun: true,
		fb: false,
		p: (
			[
				[-5, 0],
				[-5.2, -1.9],
				[-0.5, -19],
				[-1.3, 19],
				[-1.3, 11.5],
				[-0.65, -5.2],
			] as FwdLat[]
		).concat(OLP),
	},
	trips: {
		gun: true,
		fb: false,
		split: true,
		p: (
			[
				[-5, 0],
				[-5.2, -1.9],
				[-0.5, -18.5],
				[-0.5, 20],
				[-1.3, 14],
				[-1.3, 8.2],
			] as FwdLat[]
		).concat(OLP),
	},
	iform: {
		gun: false,
		fb: true,
		p: (
			[
				[-1.15, 0],
				[-7.2, 0],
				[-0.5, -18],
				[-1.3, 18],
				[-4.3, 0],
				[-0.65, 5.2],
			] as FwdLat[]
		).concat(OLP),
	},
	pistol: {
		gun: true,
		fb: false,
		p: (
			[
				[-4.2, 0],
				[-6.8, 0],
				[-0.5, -18.5],
				[-1.3, 18.5],
				[-1.3, -11],
				[-0.65, 5.2],
			] as FwdLat[]
		).concat(OLP),
	},
	spread: {
		gun: true,
		fb: false,
		split: true,
		p: (
			[
				[-5, 0],
				[-5.2, 1.9],
				[-0.5, -19.5],
				[-1.3, 19.5],
				[-1.3, -12],
				[-0.65, 11],
			] as FwdLat[]
		).concat(OLP),
	},
	bunch: {
		gun: true,
		fb: false,
		split: true,
		p: (
			[
				[-5, 0],
				[-5.2, -1.9],
				[-0.5, -19],
				[-0.9, 11.8],
				[-1.6, 10],
				[-0.7, 8],
			] as FwdLat[]
		).concat(OLP),
	},
	empty: {
		gun: true,
		fb: false,
		split: true,
		empty: true,
		p: (
			[
				[-5, 0],
				[-0.9, -12],
				[-0.5, -19.5],
				[-0.5, 19.5],
				[-1.3, 12],
				[-0.65, 6.5],
			] as FwdLat[]
		).concat(OLP),
	},
	// Slot Z is a second tight end on the line and slot S a fullback
	jumbo: {
		gun: false,
		fb: true,
		p: (
			[
				[-1.15, 0],
				[-7.2, 0],
				[-0.5, -18],
				[-0.65, -5.2],
				[-4.3, 0],
				[-0.65, 5.2],
			] as FwdLat[]
		).concat(OLP),
	},
};

export const FNAME: FormNames = {
	single: "Singleback",
	gun: "Shotgun",
	trips: "Gun Trips",
	iform: "I Formation",
	pistol: "Pistol",
	spread: "Gun Spread",
	bunch: "Gun Bunch",
	empty: "Empty",
	jumbo: "Jumbo",
};
/* Route keys: X and Z wide receivers, S slot, Y tight end, H running back. Each is [route, depth, side]. */
export const PLAYBOOK: Playbook = [
	{
		id: "iz",
		name: "Inside Zone",
		grp: "Run",
		form: "single",
		kind: "run",
		run: { k: "inside", s: 1 },
	},
	{
		id: "iso",
		name: "Lead Iso",
		grp: "Run",
		form: "iform",
		kind: "run",
		run: { k: "inside", s: -1, sh: 0.3 },
		tk: 0.05,
	},
	{
		id: "power",
		name: "Power",
		grp: "Run",
		form: "iform",
		kind: "run",
		run: { k: "tackle", s: 1, sh: 0.07 },
		tk: -0.12,
	},
	{
		id: "otk",
		name: "Off Tackle",
		grp: "Run",
		form: "single",
		kind: "run",
		run: { k: "tackle", s: -1 },
	},
	{
		id: "stretch",
		name: "Stretch",
		grp: "Run",
		form: "single",
		kind: "run",
		run: { k: "outside", s: 1 },
	},
	{
		id: "toss",
		name: "Toss Sweep",
		grp: "Run",
		form: "iform",
		kind: "run",
		run: { k: "outside", s: -1, toss: true, sh: 0.55 },
		tk: 0.13,
	},
	{
		id: "draw",
		name: "Draw",
		grp: "Run",
		form: "gun",
		kind: "run",
		run: { k: "inside", s: 1, draw: true, sh: 0.07 },
		tk: -0.15,
	},
	{
		id: "sneak",
		name: "QB Sneak",
		grp: "Run",
		form: "iform",
		kind: "run",
		rare: true,
		run: { k: "sneak", s: 1 },
	},
	{
		id: "slants",
		name: "Slants",
		grp: "Quick pass",
		form: "gun",
		kind: "pass",
		depth: "quick",
		routes: {
			X: ["slant"],
			Z: ["slant"],
			S: ["out", 5],
			Y: ["flat", 0, -1],
			H: ["check", 0, 1],
		},
		tk: 0.06,
	},
	{
		id: "stick",
		name: "Stick",
		grp: "Quick pass",
		form: "gun",
		kind: "pass",
		depth: "quick",
		routes: {
			X: ["go"],
			Z: ["hitch"],
			S: ["out", 5],
			Y: ["hitch"],
			H: ["flat", 0, -1],
		},
	},
	{
		id: "hitches",
		name: "Hitches",
		grp: "Quick pass",
		form: "single",
		kind: "pass",
		depth: "quick",
		routes: {
			X: ["hitch"],
			Z: ["hitch"],
			S: ["hitch"],
			Y: ["drag"],
			H: ["check", 0, -1],
		},
	},
	{
		id: "mesh",
		name: "Mesh",
		grp: "Quick pass",
		form: "gun",
		kind: "pass",
		depth: "quick",
		routes: {
			X: ["drag"],
			Z: ["corner"],
			S: ["drag"],
			Y: ["curl", 7],
			H: ["flat", 0, -1],
		},
	},
	{
		id: "curlflat",
		name: "Curl Flat",
		grp: "Dropback",
		form: "single",
		kind: "pass",
		depth: "mid",
		routes: {
			X: ["curl"],
			Z: ["curl"],
			S: ["out", 4],
			Y: ["flat", 0, 1],
			H: ["check", 0, -1],
		},
	},
	{
		id: "dagger",
		name: "Dagger",
		grp: "Dropback",
		form: "gun",
		kind: "pass",
		depth: "mid",
		routes: {
			X: ["in", 13],
			Z: ["comeback"],
			S: ["seam"],
			Y: ["drag"],
			H: ["check", 0, 1],
		},
	},
	{
		id: "smash",
		name: "Smash",
		grp: "Dropback",
		form: "trips",
		kind: "pass",
		depth: "mid",
		routes: {
			X: ["comeback"],
			Z: ["hitch"],
			S: ["corner"],
			Y: ["in", 8],
			H: ["flat", 0, -1],
		},
	},
	{
		id: "flood",
		name: "Flood",
		grp: "Dropback",
		form: "trips",
		kind: "pass",
		depth: "mid",
		routes: { X: ["post"], Z: ["go"], S: ["out", 11], Y: ["flat", 0, 1] },
	},
	{
		id: "ycross",
		name: "Y Cross",
		grp: "Dropback",
		form: "single",
		kind: "pass",
		depth: "mid",
		routes: {
			X: ["post"],
			Z: ["comeback"],
			S: ["drag"],
			Y: ["in", 12],
			H: ["flat", 0, 1],
		},
	},
	{
		id: "levels",
		name: "Levels",
		grp: "Dropback",
		form: "gun",
		kind: "pass",
		depth: "mid",
		routes: {
			X: ["in", 5],
			Z: ["go"],
			S: ["in", 12],
			Y: ["hitch"],
			H: ["check", 0, 1],
		},
	},
	{
		id: "pacross",
		name: "PA Crossers",
		grp: "Play action",
		form: "iform",
		kind: "pass",
		depth: "mid",
		pa: true,
		routes: { X: ["in", 14], Z: ["post"], Y: ["flat", 0, 1] },
	},
	{
		id: "pashot",
		name: "PA Post",
		grp: "Play action",
		form: "single",
		kind: "pass",
		depth: "deep",
		pa: true,
		routes: { X: ["post"], Z: ["go"], S: ["in", 14] },
	},
	{
		id: "verts",
		name: "Four Verticals",
		grp: "Deep",
		form: "gun",
		kind: "pass",
		depth: "deep",
		routes: {
			X: ["go"],
			Z: ["go"],
			S: ["seam"],
			Y: ["seam"],
			H: ["check", 0, 1],
		},
	},
	{
		id: "mills",
		name: "Mills",
		grp: "Deep",
		form: "gun",
		kind: "pass",
		depth: "deep",
		routes: {
			X: ["post"],
			Z: ["go"],
			S: ["in", 14],
			Y: ["curl", 8],
			H: ["check", 0, 1],
		},
	},
	{
		id: "sail",
		name: "Sail",
		grp: "Deep",
		form: "trips",
		kind: "pass",
		depth: "deep",
		routes: {
			X: ["in", 15],
			Z: ["go"],
			S: ["corner"],
			Y: ["out", 6],
			H: ["wheel", 0, -1],
		},
	},
	{
		id: "hailmary",
		name: "Hail Mary",
		grp: "Deep",
		form: "trips",
		kind: "pass",
		depth: "deep",
		rare: true,
		routes: { X: ["go"], Z: ["go"], S: ["seam"], Y: ["seam"] },
	},
];
export const DCALLS: DCalls = [
	{ id: "c3", name: "Cover 3", cover: "c3", blitz: [], shell: 1 },
	{ id: "c1", name: "Cover 1 Man", cover: "man", blitz: [], shell: 1 },
	{ id: "c2", name: "Cover 2", cover: "c2", blitz: [], shell: 2 },
	{ id: "c4", name: "Quarters", cover: "c4", blitz: [], shell: 2 },
	{
		id: "mike",
		name: "Mike Blitz",
		cover: "man",
		blitz: [5],
		shell: 1,
		press: true,
	},
	{ id: "fire", name: "Fire Zone", cover: "c3", blitz: [4], shell: 1 },
	{
		id: "zero",
		name: "All Out Blitz",
		cover: "man0",
		blitz: [4, 5],
		shell: 0,
		press: true,
	},
];
export function routeRel(
	name: RouteName,
	sf: number,
	sl: number,
	side?: number | null,
	dd?: number,
): RouteRel {
	const ins = side !== undefined && side !== null ? side : sl > 0 ? -1 : 1,
		back = sf < -2;
	let q: FwdLat[],
		cont = true,
		brk = 1;
	switch (name) {
		case "hitch":
			q = [
				[5.5, 0],
				[4.4, 0.7 * ins],
			];
			cont = false;
			break;
		case "curl":
			q = [
				[dd || 11.5, 0],
				[(dd || 11.5) - 1.7, 1.3 * ins],
			];
			cont = false;
			break;
		case "slant":
			q = [
				[2.4, 0],
				[7.6, 10 * ins],
			];
			break;
		case "out":
			q = [
				[dd || 10, 0],
				[dd || 10, -8 * ins],
			];
			cont = false;
			break;
		case "in":
			q = [
				[dd || 12, 0],
				[(dd || 12) + 0.5, 14 * ins],
			];
			break;
		case "go":
			q = [
				[14, 0],
				[45, 0],
			];
			break;
		case "post":
			q = [
				[12, 0],
				[34, 12 * ins],
			];
			break;
		case "corner":
			q = [
				[12, 0],
				[28, -10 * ins],
			];
			break;
		case "drag":
			q = [
				[2, 0],
				[3.6, 24 * ins],
			];
			break;
		case "comeback":
			q = [
				[14.5, 0],
				[11.8, -3 * ins],
			];
			cont = false;
			break;
		case "seam":
			q = [
				[12, 0],
				[42, 0],
			];
			break;
		case "flat":
			q = [
				[back ? 4.5 : 1, 5 * ins],
				[back ? 7.5 : 2.6, 12 * ins],
			];
			cont = false;
			break;
		case "check":
			q = [[back ? 6.5 : 3, 3.5 * ins]];
			cont = false;
			brk = 0;
			break;
		case "wheel":
			q = [
				[back ? 5 : 1, 8 * ins],
				[back ? 9 : 4, 12 * ins],
				[30, 14 * ins],
			];
			brk = 2;
			break;
		case "angle":
			q = [
				[back ? 4 : 5, -3 * ins],
				[back ? 7.5 : 9, 4 * ins],
			];
			break;
		case "whip":
			q = [
				[5, 3.5 * ins],
				[4.6, -4 * ins],
			];
			cont = false;
			break;
		case "sluggo":
			q = [
				[2.4, 0],
				[5, 3 * ins],
				[14, 3.2 * ins],
				[40, 3.2 * ins],
			];
			brk = 2;
			break;
		case "over":
			q = [
				[9, 3 * ins],
				[18, 20 * ins],
			];
			break;
		case "fade":
			q = [
				[7, -2.5 * ins],
				[38, -3.5 * ins],
			];
			break;
		default:
			q = [[5, 0]];
			cont = false;
	}
	return { pts: q.map((p): FwdLat => [sf + p[0], sl + p[1]]), cont, brk };
}
