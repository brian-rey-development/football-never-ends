import type {
	DCall,
	DCalls,
	FormId,
	PassDepth,
	PassPlayDef,
	Playbook,
	PlaybookGroup,
	RouteSet,
	RunPlayDef,
	RunSpec,
} from "../types.ts";

/* Kept apart from PLAYBOOK because the base callers pick from it at random, so one more entry would change every replay. */

const run = <const Id extends string>(
	id: Id,
	name: string,
	form: FormId,
	spec: RunSpec,
	tk = 0,
): RunPlayDef<Id> => ({
	id,
	name,
	grp: "Run",
	form,
	kind: "run",
	run: spec,
	tk,
});

const pass =
	(grp: PlaybookGroup, depth: PassDepth) =>
	<const Id extends string>(
		id: Id,
		name: string,
		form: FormId,
		routes: RouteSet,
	): PassPlayDef<Id> => ({
		id,
		name,
		grp,
		form,
		kind: "pass",
		depth,
		pa: grp === "Play action",
		routes,
	});

const quick = pass("Quick pass", "quick");
const drop = pass("Dropback", "mid");
const boot = pass("Play action", "mid");
const deep = pass("Deep", "deep");

const RUNS = [
	run("duo", "Duo", "single", { k: "inside", s: -1, sh: 0.15 }, -0.05),
	run("trap", "Trap", "iform", { k: "inside", s: 1, sh: 0.15 }, -0.05),
	run("counter", "Counter", "gun", { k: "tackle", s: 1, sh: 0.2 }, -0.05),
	run("gpower", "Gun Power", "gun", { k: "tackle", s: 1, sh: 0.07 }, -0.08),
	run(
		"pzone",
		"Pistol Zone",
		"pistol",
		{ k: "inside", s: -1, sh: 0.15 },
		-0.08,
	),
	run("ppower", "Pistol Power", "pistol", { k: "tackle", s: 1, sh: 0.15 }),
	run("pstretch", "Pistol Stretch", "pistol", { k: "outside", s: 1 }),
	run("wzone", "Wide Zone Weak", "single", { k: "outside", s: -1 }),
	run(
		"crack",
		"Crack Toss",
		"single",
		{ k: "outside", s: -1, toss: true, sh: 0.55 },
		0.13,
	),
	run(
		"szone",
		"Spread Zone",
		"spread",
		{ k: "inside", s: -1, sh: 0.15 },
		-0.08,
	),
	run(
		"sdraw",
		"Spread Draw",
		"spread",
		{ k: "inside", s: 1, draw: true, sh: 0.07 },
		-0.15,
	),
	run("bsweep", "Bunch Sweep", "bunch", { k: "outside", s: -1, sh: 0.2 }, -0.1),
	run("sweep", "Gun Sweep", "gun", { k: "outside", s: 1 }, -0.1),
];

const QUICK = [
	quick("dslant", "Double Slants", "spread", {
		X: ["slant"],
		S: ["slant"],
		Y: ["slant"],
		Z: ["slant"],
		H: ["flat", 0, 1],
	}),
	quick("qouts", "Quick Outs", "spread", {
		X: ["out", 5],
		S: ["hitch"],
		Y: ["hitch"],
		Z: ["out", 5],
		H: ["check", 0, -1],
	}),
	quick("spacing", "Spacing", "bunch", {
		X: ["slant"],
		Z: ["hitch"],
		S: ["flat", 0, 1],
		Y: ["curl", 6],
		H: ["check", 0, -1],
	}),
	quick("snag", "Snag", "bunch", {
		X: ["go"],
		Z: ["corner"],
		S: ["flat", 0, 1],
		Y: ["hitch"],
		H: ["check", 0, -1],
	}),
	quick("fadeout", "Fade Out", "single", {
		X: ["fade"],
		Z: ["fade"],
		S: ["out", 5],
		Y: ["hitch"],
		H: ["check", 0, 1],
	}),
	quick("whips", "Whip", "spread", {
		X: ["go"],
		S: ["whip"],
		Y: ["whip"],
		Z: ["hitch"],
		H: ["check", 0, 1],
	}),
	quick("emesh", "Empty Mesh", "empty", {
		X: ["curl", 7],
		S: ["drag"],
		Y: ["drag"],
		Z: ["corner"],
		H: ["hitch"],
	}),
	quick("estick", "Empty Stick", "empty", {
		X: ["slant"],
		S: ["out", 5],
		Y: ["hitch"],
		Z: ["go"],
		H: ["hitch"],
	}),
];

const DROPBACK = [
	drop("drive", "Drive", "single", {
		X: ["post"],
		S: ["drag"],
		Z: ["in", 11],
		Y: ["flat", 0, 1],
		H: ["check", 0, -1],
	}),
	drop("shallow", "Shallow Cross", "gun", {
		X: ["drag"],
		S: ["in", 12],
		Z: ["comeback"],
		Y: ["seam"],
		H: ["flat", 0, -1],
	}),
	drop("scissors", "Scissors", "spread", {
		X: ["curl"],
		S: ["corner"],
		Z: ["post"],
		Y: ["drag"],
		H: ["check", 0, 1],
	}),
	drop("ddig", "Double Dig", "gun", {
		X: ["in", 12],
		Z: ["in", 14],
		S: ["seam"],
		Y: ["flat", 0, -1],
		H: ["check", 0, 1],
	}),
	drop("texas", "Texas", "gun", {
		X: ["post"],
		Z: ["comeback"],
		S: ["out", 9],
		Y: ["hitch"],
		H: ["angle"],
	}),
	drop("spot", "Spot", "bunch", {
		X: ["in", 12],
		Z: ["corner"],
		S: ["flat", 0, 1],
		Y: ["curl", 6],
		H: ["check", 0, -1],
	}),
	drop("allcurl", "All Curls", "empty", {
		X: ["curl"],
		S: ["curl", 9],
		Y: ["curl", 7],
		Z: ["curl"],
		H: ["hitch"],
	}),
	drop("ycorner", "Y Corner", "single", {
		X: ["in", 10],
		Z: ["curl"],
		S: ["flat", 0, -1],
		Y: ["corner"],
		H: ["check", 0, 1],
	}),
	drop("sluggo", "Sluggo Seam", "spread", {
		X: ["sluggo"],
		S: ["out", 5],
		Y: ["seam"],
		Z: ["hitch"],
		H: ["check", 0, 1],
	}),
	drop("deepover", "Deep Over", "single", {
		X: ["over"],
		Z: ["comeback"],
		S: ["flat", 0, -1],
		Y: ["drag"],
		H: ["check", 0, 1],
	}),
];

const SHOTS = [
	boot("paflood", "PA Flood", "single", {
		X: ["post"],
		Z: ["go"],
		S: ["out", 11],
		Y: ["flat", 0, 1],
	}),
	boot("paleak", "PA Leak", "iform", {
		X: ["over"],
		Z: ["comeback"],
		Y: ["seam"],
		F: ["flat", 0, 1],
	}),
	boot("payankee", "PA Yankee", "single", {
		X: ["post"],
		Z: ["over"],
		S: ["flat", 0, -1],
	}),
	boot("paseams", "Pistol PA Seams", "pistol", {
		X: ["curl"],
		Z: ["comeback"],
		S: ["seam"],
		Y: ["seam"],
	}),
	boot("paover", "PA Over", "pistol", {
		X: ["post"],
		Z: ["over"],
		Y: ["flat", 0, 1],
	}),
	deep("switch", "Switch Verts", "spread", {
		X: ["go"],
		S: ["fade"],
		Y: ["seam"],
		Z: ["seam"],
		H: ["check", 0, 1],
	}),
	deep("postwheel", "Post Wheel", "gun", {
		X: ["go"],
		Z: ["post"],
		S: ["in", 8],
		Y: ["hitch"],
		H: ["wheel", 0, -1],
	}),
	deep("dpost", "Double Post", "spread", {
		X: ["post"],
		Z: ["post"],
		S: ["seam"],
		Y: ["curl", 8],
		H: ["check", 0, 1],
	}),
	deep("slotfade", "Slot Fade", "spread", {
		X: ["comeback"],
		S: ["fade"],
		Y: ["drag"],
		Z: ["hitch"],
		H: ["check", 0, 1],
	}),
	deep("bsail", "Bunch Sail", "bunch", {
		X: ["post"],
		Z: ["go"],
		S: ["out", 8],
		Y: ["corner"],
		H: ["check", 0, -1],
	}),
	deep("everts", "Empty Verts", "empty", {
		X: ["go"],
		S: ["seam"],
		Y: ["seam"],
		Z: ["go"],
		H: ["hitch"],
	}),
];

// Last on purpose, the golden snaps name plays by their position in this list
const PERSONNEL = [
	quick("iform_flat", "I Flats", "iform", {
		X: ["slant"],
		Z: ["hitch"],
		Y: ["flat", 0, 1],
		F: ["flat", 0, -1],
	}),
	boot("iform_post", "I PA Post", "iform", {
		X: ["post"],
		Z: ["comeback"],
		Y: ["drag"],
		F: ["flat", 0, 1],
	}),
	boot("jumbo_boot", "Jumbo Boot", "jumbo", {
		X: ["post"],
		Z: ["drag"],
		Y: ["corner"],
		F: ["flat", 0, 1],
	}),
	boot("jumbo_leak", "Jumbo Leak", "jumbo", {
		X: ["over"],
		Z: ["seam"],
		Y: ["flat", 0, 1],
		H: ["check"],
	}),
	run("jumbo_dive", "Jumbo Dive", "jumbo", { k: "inside", s: -1, sh: 0.2 }),
	run(
		"jumbo_power",
		"Jumbo Power",
		"jumbo",
		{ k: "tackle", s: 1, sh: 0.07 },
		-0.1,
	),
];

export const CONCEPTS: Playbook = [
	...RUNS,
	...QUICK,
	...DROPBACK,
	...SHOTS,
	...PERSONNEL,
];

const pressure = <const Id extends string>(call: DCall<Id>): DCall<Id> => call;

const BLITZES = [
	pressure({
		id: "c3press",
		name: "Cover 3 Press",
		cover: "c3",
		blitz: [],
		shell: 1,
		press: true,
	}),
	pressure({
		id: "c4press",
		name: "Quarters Press",
		cover: "c4",
		blitz: [],
		shell: 2,
		press: true,
	}),
	pressure({
		id: "will",
		name: "Will Blitz",
		cover: "man",
		blitz: [4],
		shell: 1,
		press: true,
	}),
	pressure({
		id: "sfire",
		name: "Safety Blitz",
		cover: "c3",
		blitz: [10],
		shell: 1,
	}),
	pressure({
		id: "tblitz",
		name: "Cover 2 Blitz",
		cover: "c2",
		blitz: [5],
		shell: 2,
	}),
	pressure({
		id: "qblitz",
		name: "Quarters Blitz",
		cover: "c4",
		blitz: [4],
		shell: 2,
	}),
];

export const PRESSURES: DCalls = BLITZES;
