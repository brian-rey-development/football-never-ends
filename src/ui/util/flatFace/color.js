import { clamp } from "@fne/kernel";

export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

export const mul = (a, k) => a.map((x, i) => x * (Array.isArray(k) ? k[i] : k));

export const rgba = (c, a = 1) =>
	`rgba(${c.map((x) => Math.round(clamp(x, 0, 255))).join(",")},${a})`;

const HEX_COLOR = /^#[\da-f]{6}$/i;

const FALLBACK_COLOR = [90, 96, 108];

export const hexToRgb = (hex) =>
	HEX_COLOR.test(hex)
		? [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
		: FALLBACK_COLOR;

export const WHITE = [255, 255, 255];

export const BLACK = [0, 0, 0];
