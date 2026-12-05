import { clamp } from "@fne/kernel";
import type { Channel, Rgb } from "./types.ts";

export const mapRgb = (c: Rgb, fn: (x: number, i: Channel) => number): Rgb => [
	fn(c[0], 0),
	fn(c[1], 1),
	fn(c[2], 2),
];

export const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
	mapRgb(a, (x, i) => x + (b[i] - x) * t);

export const mul = (a: Rgb, k: number | Rgb): Rgb =>
	mapRgb(a, (x, i) => x * (typeof k === "number" ? k : k[i]));

const MAX_CHANNEL = 255;

export const rgba = (c: Rgb, a = 1) =>
	`rgba(${c.map((x) => Math.round(clamp(x, 0, MAX_CHANNEL))).join(",")},${a})`;

const HEX_COLOR = /^#[\da-f]{6}$/i;
const FALLBACK_COLOR: Rgb = [90, 96, 108];
const HEX_RADIX = 16;
const hexChannel = (hex: string, from: number) =>
	Number.parseInt(hex.slice(from, from + 2), HEX_RADIX);

export const hexToRgb = (hex: string): Rgb =>
	HEX_COLOR.test(hex)
		? [hexChannel(hex, 1), hexChannel(hex, 3), hexChannel(hex, 5)]
		: FALLBACK_COLOR;

export const WHITE: Rgb = [255, 255, 255];

export const BLACK: Rgb = [0, 0, 0];
