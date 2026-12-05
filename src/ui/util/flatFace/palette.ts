import { BLACK, WHITE, mix, mul } from "./color.ts";
import { lerp } from "./random.ts";
import type { Palette, Person, Rgb } from "./types.ts";

// Light on dark skin reads as a warm sheen, while a white highlight turns it grey
const WARM_SHEEN: Rgb = [214, 150, 104];

export const palette = (p: Person): Palette => {
	const { skin, tone } = p;
	return {
		base: skin,
		shadow: mul(skin, p.female ? [0.9, 0.84, 0.82] : [0.87, 0.8, 0.77]),
		cast: mul(skin, [0.76, 0.67, 0.63]),
		deep: mul(skin, [0.66, 0.55, 0.51]),
		line: mul(skin, [0.4, 0.28, 0.25]),
		light: mix(
			skin,
			mix([255, 242, 226], WARM_SHEEN, tone),
			lerp(0.3, 0.22, tone),
		),
		lip: p.female
			? mix(skin, mix([206, 86, 98], [130, 54, 64], tone), 0.72)
			: mix(skin, mix([198, 104, 100], [122, 66, 66], tone), 0.5),
		hairLight:
			p.hair[0] + p.hair[1] + p.hair[2] < 170
				? mix(p.hair, [132, 140, 160], 0.26)
				: mix(p.hair, WHITE, 0.24),
		hairDark: mix(p.hair, BLACK, 0.3),
	};
};
