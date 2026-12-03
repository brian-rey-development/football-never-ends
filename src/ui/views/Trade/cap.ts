import { THOUSANDS_PER_MILLION } from "../../components/domain/money.ts";

export type CapType = "hard" | "soft" | "none";

// Payroll before and after the deal, in millions like the trade summary
export type Payroll = { before: number; after: number };

export type CapState = Payroll & {
	cap: number | undefined;
	over: number;
	blocks: boolean;
};

// A hard cap stops a deal only when it leaves a team over the cap and paying more than before, which is the worker's rule in trade summary
export const capStateOf = (
	payroll: Payroll,
	capThousands: number,
	type: CapType,
): CapState => {
	const cap =
		type === "none" ? undefined : capThousands / THOUSANDS_PER_MILLION;
	const over = cap === undefined ? 0 : payroll.after - cap;
	return {
		...payroll,
		cap,
		over,
		blocks: type === "hard" && over > 0 && payroll.after > payroll.before,
	};
};
