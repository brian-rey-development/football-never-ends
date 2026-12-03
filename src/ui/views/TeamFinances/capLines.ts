import type { BarTone } from "@fne/ui";
import type { BulletMarker } from "@fne/ui";
import { copy } from "../../copy.ts";
import { THOUSANDS_PER_MILLION } from "../../components/domain/money.ts";

export type CapLines = {
	salaryCap: number;
	salaryCapType: string;
	minPayroll: number;
	luxuryPayroll: number;
	luxuryTax: number;
};

const HEADROOM = 1.1;

const inMillions = (thousands: number) => thousands / THOUSANDS_PER_MILLION;

const hasTax = (lines: CapLines) =>
	lines.salaryCapType !== "hard" && lines.luxuryTax !== 0;

// The floor, cap and tax lines a payroll is read against, in millions. A league without a cap or a tax simply has fewer lines
export const capMarkers = (lines: CapLines): BulletMarker[] => [
	{
		value: inMillions(lines.minPayroll),
		label: copy.teamFinances.capLine.floor,
	},
	...(lines.salaryCapType === "none"
		? []
		: [
				{
					value: inMillions(lines.salaryCap),
					label: copy.teamFinances.capLine.cap,
				},
			]),
	...(hasTax(lines)
		? [
				{
					value: inMillions(lines.luxuryPayroll),
					label: copy.teamFinances.capLine.tax,
				},
			]
		: []),
];

// One scale for every payroll shown together, so bars compare by length
export const capDomain = (
	payrolls: readonly number[],
	markers: readonly BulletMarker[],
): readonly [number, number] => [
	0,
	Math.max(...payrolls, ...markers.map((m) => m.value)) * HEADROOM,
];

export const payrollTone = (payroll: number, lines: CapLines): BarTone => {
	if (lines.salaryCapType !== "none" && payroll > inMillions(lines.salaryCap)) {
		return "worse";
	}
	return payroll < inMillions(lines.minPayroll) ? "grey" : "accent";
};
