import type { CSSProperties } from "react";

const MIN_CONTRAST = 4.5;
const SHIFT_STEP = 0.08;
const MAX_STEPS = 12;
const LIGHT_SURFACE: Rgb = [255, 255, 255];
const DARK_SURFACE: Rgb = [35, 39, 44];
const LIGHT_FALLBACK = "#1f4e8c";
const DARK_FALLBACK = "#8fb0ff";
const HEX_RE = /^#?([\da-f]{6})$/i;
const SRGB_THRESHOLD = 0.03928;

type Rgb = [number, number, number];

const parseHex = (hex: string): Rgb | undefined => {
	const match = HEX_RE.exec(hex.trim());
	if (!match) {
		return undefined;
	}
	const n = Number.parseInt(match[1]!, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const channel = (c: number) => {
	const v = c / 255;
	return v <= SRGB_THRESHOLD ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const luminance = ([r, g, b]: Rgb) =>
	0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

const contrast = (a: Rgb, b: Rgb) => {
	const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
	return (hi! + 0.05) / (lo! + 0.05);
};

const toHex = (rgb: Rgb) =>
	`#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

const darken = (rgb: Rgb, amount: number): Rgb =>
	rgb.map((c) => c * (1 - amount)) as Rgb;

const lighten = (rgb: Rgb, amount: number): Rgb =>
	rgb.map((c) => c + (255 - c) * amount) as Rgb;

const MIN_CHROMA = 60;

const chroma = (rgb: Rgb) => Math.max(...rgb) - Math.min(...rgb);

// Black, white and gray carry no identity, so the first colorful team color wins
const pickColor = (colors: readonly string[]) => {
	const parsed = colors
		.map(parseHex)
		.filter((rgb): rgb is Rgb => rgb !== undefined);
	return parsed.find((rgb) => chroma(rgb) >= MIN_CHROMA) ?? parsed[0];
};

// Team colors are picked for jerseys, not text, so each is shifted away from the surface until it reads on it
const readableOn = (
	rgb: Rgb,
	surface: Rgb,
	shift: (rgb: Rgb, amount: number) => Rgb,
	minContrast = MIN_CONTRAST,
) => {
	for (let i = 0; i <= MAX_STEPS; i++) {
		const candidate = shift(rgb, i * SHIFT_STEP);
		if (contrast(candidate, surface) >= minContrast) {
			return toHex(candidate);
		}
	}
	return undefined;
};

// Both variants are set and the theme stylesheet picks one, so the accent follows a theme switch without a rerender
export const teamAccentVars = (colors: readonly string[]) => {
	const rgb = pickColor(colors);
	return {
		"--team-light":
			(rgb && readableOn(rgb, LIGHT_SURFACE, darken)) ?? LIGHT_FALLBACK,
		"--team-dark":
			(rgb && readableOn(rgb, DARK_SURFACE, lighten)) ?? DARK_FALLBACK,
	} as CSSProperties;
};

const MIN_TEAM_DISTANCE = 110;
const NEUTRAL_LIGHT = "#5b6573";
const NEUTRAL_DARK = "#aab3be";

const distance = (a: Rgb, b: Rgb) =>
	Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const colorful = (colors: readonly string[]) =>
	colors
		.map(parseHex)
		.filter(
			(rgb): rgb is Rgb => rgb !== undefined && chroma(rgb) >= MIN_CHROMA,
		);

const pickDistinct = (colors: readonly string[], avoid: Rgb | undefined) =>
	avoid === undefined
		? pickColor(colors)
		: colorful(colors).find((rgb) => distance(rgb, avoid) >= MIN_TEAM_DISTANCE);

// Match --turf in tokens.scss (packages/ui/src) for each theme. Marks on the field only need to stand out as shapes, so 3:1 is enough
const TURF_LIGHT: Rgb = [53, 106, 71];
const TURF_DARK: Rgb = [41, 82, 58];
const FIELD_CONTRAST = 3;
const FIELD_FALLBACK = "#e8edf2";

const onTurf = (rgb: Rgb | undefined, turf: Rgb) =>
	(rgb &&
		(readableOn(rgb, turf, lighten, FIELD_CONTRAST) ??
			readableOn(rgb, turf, darken, FIELD_CONTRAST))) ??
	FIELD_FALLBACK;

const teamVars = (rgb: Rgb | undefined, prefix: string) => ({
	[`--${prefix}-field-light`]: onTurf(rgb, TURF_LIGHT),
	[`--${prefix}-field-dark`]: onTurf(rgb, TURF_DARK),
	[`--${prefix}-light`]:
		(rgb && readableOn(rgb, LIGHT_SURFACE, darken)) ?? NEUTRAL_LIGHT,
	[`--${prefix}-dark`]:
		(rgb && readableOn(rgb, DARK_SURFACE, lighten)) ?? NEUTRAL_DARK,
});

// Two teams share one screen, so the second team falls back to another of its colors, then to grey, when both teams wear similar colors
export const matchAccentVars = (
	colors: readonly [readonly string[], readonly string[]],
	prefixes: readonly [string, string] = ["mc-t0", "mc-t1"],
) => {
	const first = pickColor(colors[0]);
	const second = pickDistinct(colors[1], first);
	return {
		...teamVars(first, prefixes[0]),
		...teamVars(second, prefixes[1]),
	} as CSSProperties;
};

const WHITE: Rgb = [255, 255, 255];
const BAND_BASE: Rgb = [31, 34, 40];
const BAND_DEPTH = 0.3;
const BAND_MAX_SHIFT = 0.3;
const ON_BAND_CONTRAST = 2;

const mix = (a: Rgb, b: Rgb, amount: number): Rgb =>
	a.map((c, i) => c + (b[i]! - c) * amount) as Rgb;

const holdsWhite = (rgb: Rgb) => {
	for (let amount = 0; amount <= BAND_MAX_SHIFT; amount += SHIFT_STEP) {
		const candidate = darken(rgb, amount);
		if (contrast(candidate, WHITE) >= MIN_CONTRAST) {
			return candidate;
		}
	}
	return undefined;
};

// The team's own color fills the band, deepened toward charcoal so white text holds. A light color such as a gold gives way to the next team color that can carry white text
const pickBand = (parsed: readonly Rgb[]) => {
	const base = parsed.map(holdsWhite).find((rgb) => rgb !== undefined);
	return base ? mix(base, BAND_BASE, BAND_DEPTH) : BAND_BASE;
};

const showsOn = (band: Rgb) => (rgb: Rgb) =>
	contrast(rgb, band) >= ON_BAND_CONTRAST &&
	distance(rgb, band) >= MIN_TEAM_DISTANCE;

// The stripe is the team's second identity: its first other color that stands out on the band, or the band color lightened when none does
const pickStripe = (parsed: readonly Rgb[], band: Rgb) => {
	const shown = parsed.find(showsOn(band));
	return shown
		? toHex(shown)
		: readableOn(band, band, lighten, ON_BAND_CONTRAST);
};

// Each team's header is drawn in its own colors: the band, a stripe above it in a second team color, its abbreviation as a watermark, and a white action button that reads on any band
export const bandVars = (colors: readonly string[]) => {
	const parsed = colors
		.map(parseHex)
		.filter((rgb): rgb is Rgb => rgb !== undefined);
	const band = pickBand(parsed);
	return {
		"--band": toHex(band),
		"--band-stripe": pickStripe(parsed, band) ?? "transparent",
		"--band-action": "#fff",
		"--band-action-ink": toHex(band),
	} as CSSProperties;
};
