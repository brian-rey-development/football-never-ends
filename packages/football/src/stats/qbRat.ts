import { clamp } from "@fne/kernel";

export const qbRat = (ps: {
	pss: number;
	pssCmp: number;
	pssInt: number;
	pssYds: number;
	pssTD: number;
}) => {
	const a = clamp((ps.pssCmp / ps.pss - 0.3) * 5, 0, 2.375);
	const b = clamp((ps.pssYds / ps.pss - 3) * 0.25, 0, 2.375);
	const c = clamp((ps.pssTD / ps.pss) * 20, 0, 2.375);
	const d = clamp(2.375 - (ps.pssInt / ps.pss) * 25, 0, 2.375);
	return ((a + b + c + d) / 6) * 100;
};
