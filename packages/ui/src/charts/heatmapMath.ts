import { clamp } from "@fne/kernel";
export const STEPS = 7;
const MIDDLE_STEP = 4;

export type HeatScale =
	| { kind: "diverging"; center: number; extent: number }
	| { kind: "sequential"; domain: readonly [number, number] };

const toStep = (share: number) =>
	clamp(Math.floor(share * STEPS) + 1, 1, STEPS);

const shareOf = (value: number, scale: HeatScale) => {
	if (scale.kind === "sequential") {
		const [lo, hi] = scale.domain;
		return hi === lo ? 0.5 : (value - lo) / (hi - lo);
	}
	return scale.extent === 0
		? 0.5
		: ((value - scale.center) / scale.extent + 1) / 2;
};

// Which of the seven colors a value gets. Step 7 is the high end unless higherIsBetter is false, which turns the scale over so a low rank reads as the strong end
export const step = (
	value: number,
	scale: HeatScale,
	higherIsBetter = true,
): number => {
	if (!Number.isFinite(value)) {
		return MIDDLE_STEP;
	}
	const raw = toStep(shareOf(value, scale));
	return higherIsBetter ? raw : STEPS + 1 - raw;
};
