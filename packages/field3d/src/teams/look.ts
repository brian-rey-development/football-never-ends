import * as THREE from "three";
import type { KitKey, TeamIdentity, TeamStyle } from "./teams.ts";

export interface Look {
	key: string;
	jersey: string;
	trim: string;
	pants: string;
	pstripe: string;
	sock: string;
	sock2: string;
	shoe: string;
	glove: string;
	mask: string;
	yoke?: string;
	num?: string;
	numOut?: string;
	pstripe2?: string;
	sleeve?: string;
	helmet?: string;
	hs?: string;
	team?: TeamIdentity;
	kit?: number;
	style?: TeamStyle;
	ref?: boolean;
	he?: string;
}

type KitColors = Required<Pick<Look, KitKey>>;

export function lookOf(t: TeamIdentity, kitArg: boolean | number): Look {
	const k = kitArg === true ? 0 : kitArg === false ? 1 : kitArg;
	const lum = (h: string): number => {
			const c = new THREE.Color(h);
			return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
		},
		W = "#f5f5f2",
		st = t.st || {};
	let L: KitColors;
	if (k === 0)
		L = {
			jersey: t.p,
			yoke: t.p,
			trim: t.s,
			num: "#ffffff",
			numOut: t.s,
			pants: t.hp,
			pstripe: t.p,
			pstripe2: t.s,
			sock: t.p,
			sock2: "#f4f4f2",
			shoe: "#f4f4f2",
			glove: t.s,
			sleeve: "#1b1d21",
		};
	else if (k === 1)
		L = {
			jersey: W,
			yoke: t.p,
			trim: t.p,
			num: t.p,
			numOut: t.s,
			pants: t.p,
			pstripe: W,
			pstripe2: t.s,
			sock: t.p,
			sock2: "#f4f4f2",
			shoe: "#1d1f23",
			glove: t.p,
			sleeve: "#f4f4f2",
		};
	else {
		const far = Math.abs(lum(t.s) - lum(t.p)) > 0.28,
			dk = lum(t.s) < 0.45;
		L = {
			jersey: t.s,
			yoke: t.s,
			trim: t.p,
			num: far ? t.p : dk ? "#ffffff" : "#15171a",
			numOut: far ? (dk ? "#ffffff" : t.s) : t.p,
			pants: far ? t.p : t.s,
			pstripe: far ? t.s : t.p,
			pstripe2: "#ffffff",
			sock: t.s,
			sock2: far ? t.p : "#f4f4f2",
			shoe: dk ? "#f4f4f2" : "#1d1f23",
			glove: t.p,
			sleeve: dk ? "#1b1d21" : "#f4f4f2",
		};
	}
	if (k === 0 || k === 1) Object.assign(L, t.uniform?.[k]);
	return Object.assign(L, {
		key: t.id + k,
		team: t,
		kit: k,
		helmet: t.helmet,
		hs: t.hs,
		he: t.he,
		mask: t.mask,
		style: st,
	});
}

export const REF_LOOK: Look = {
	key: "ref",
	ref: true,
	jersey: "#f6f6f6",
	trim: "#15171a",
	pants: "#15171a",
	pstripe: "#15171a",
	sock: "#15171a",
	sock2: "#15171a",
	shoe: "#15171a",
	glove: "#b0764d",
	mask: "#15171a",
};
