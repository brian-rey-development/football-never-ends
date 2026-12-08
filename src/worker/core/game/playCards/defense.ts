import { FORMS, type DCall } from "@fne/field";
import type {
	ArtLine,
	ArtPoint,
	CardGroup,
	PlayArt,
	PlayCard,
} from "../../../../common/liveCall.ts";

type Zone = [forward: number, across: number, deep?: boolean];

// Defender slots are four linemen, two linebackers, the nickel, two corners and two safeties
const ZONES: Record<"c2" | "c3" | "c4", Zone[]> = {
	c2: [
		[16.5, -13.5, true],
		[16.5, 13.5, true],
		[5, -18],
		[5, 18],
		[9, 0],
		[7, 7.5],
		[7, -7.5],
	],
	c3: [
		[14.5, -17.5, true],
		[14.5, 17.5, true],
		[17, 0, true],
		[6, -12.5],
		[6, 12.5],
		[7, 0.5],
	],
	c4: [
		[18, -18, true],
		[18, 18, true],
		[20, -6, true],
		[20, 6, true],
		[9, -10],
		[9, 0],
		[9, 10],
	],
};

const FRONT: ArtPoint[] = [
	[1, -4.9],
	[1, -1.9],
	[1, 0.9],
	[1, 4.1],
];
const LINEMEN = [0, 1, 2, 3];
const DEEP_MIDDLE: Zone = [17, 0, true];
const ROBBER: Zone = [6.5, 3];

const cushionOf = ({ cover, press }: DCall) => {
	if (cover === "c2") {
		return 5;
	}
	if (cover === "c4") {
		return 8.5;
	}
	return press ? 1.8 : 6.5;
};

const SAFETIES: Record<number, ArtPoint[]> = {
	0: [
		[8, 4],
		[6.5, -6.5],
	],
	1: [
		[14.5, 0],
		[7.5, -7],
	],
	2: [
		[13, -9],
		[13, 9],
	],
};

const alignment = (call: DCall): ArtPoint[] => {
	const blitz = new Set(call.blitz);
	const cushion = cushionOf(call);
	return [
		...FRONT,
		[blitz.has(4) ? 2.6 : 4.5, 4.6],
		[blitz.has(5) ? 2.8 : 4.7, -0.8],
		[4.8, 10.7],
		[cushion, -18.3],
		[cushion, 18.3],
		...SAFETIES[call.shell]!,
	];
};

const offense = (): ArtPoint[] =>
	FORMS.gun.p.slice(0, 11).map(([fwd, lat]) => [fwd * 0.8, lat]);

const manLine = (from: ArtPoint, receiver: number): ArtLine => ({
	role: "man",
	points: [from, offense()[receiver]!],
});

const isMan = ({ cover }: DCall) => cover === "man" || cover === "man0";

// The back is picked up by whichever linebacker stays home
const manLines = (call: DCall, at: ArtPoint[]): ArtLine[] => {
	const home = [5, 4].find((backer) => !call.blitz.includes(backer));
	const free = call.cover === "man0" ? [[9, 1] as const] : [];
	const pairs = [
		[7, 2] as const,
		[8, 3] as const,
		[6, 4] as const,
		[10, 5] as const,
		...free,
		...(home === undefined ? [] : [[home, 1] as const]),
	];
	return pairs.map(([defender, receiver]) => manLine(at[defender]!, receiver));
};

const manZones = (call: DCall): Zone[] => {
	const robber = ![4, 5].some((backer) => call.blitz.includes(backer));
	return [
		...(call.cover === "man0" ? [] : [DEEP_MIDDLE]),
		...(robber ? [ROBBER] : []),
	];
};

const zonesOf = (call: DCall): Zone[] => {
	if (isMan(call)) {
		return manZones(call);
	}
	const zones = ZONES[call.cover as keyof typeof ZONES] ?? ZONES.c4;
	return call.cover === "c3" && !call.blitz.includes(4)
		? [...zones, [6.5, 5]]
		: zones;
};

const rushersOf = (call: DCall) => [...LINEMEN, ...new Set(call.blitz)];

const artOf = (call: DCall): PlayArt => {
	const at = alignment(call);
	const rush: ArtLine[] = rushersOf(call).map((i) => ({
		role: "rush",
		points: [at[i]!, [-2.6, at[i]![1] * 0.45]],
	}));
	return {
		own: at,
		other: offense(),
		blockers: [],
		lines: [...rush, ...(isMan(call) ? manLines(call, at) : [])],
		zones: zonesOf(call).map(([fwd, lat, deep]) => ({
			at: [fwd, lat],
			deep: deep === true,
		})),
	};
};

const groupOf = (call: DCall): CardGroup => {
	if (call.blitz.length > 0) {
		return "blitz";
	}
	return isMan(call) ? "man" : "zone";
};

export const defenseCard = (call: DCall): PlayCard => ({
	id: call.id,
	name: call.name,
	group: groupOf(call),
	rushers: rushersOf(call).length,
	art: artOf(call),
});
