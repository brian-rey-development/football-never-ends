import {
	BarFigure,
	Bullet,
	ChangeLine,
	DivergingBar,
	type BarTone,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { MAX_STEPS, stepsText, type PositionChange } from "./impact.ts";
import { money, moneyMillions } from "../../components/domain/money.ts";

const SHOWN = 2;
const THOUSANDS_PER_MILLION = 1000;
const DOMAIN_ROOM = 1.12;

const toneOf = (steps: number): BarTone => (steps > 0 ? "better" : "worse");

const changed = (changes: PositionChange[]) =>
	changes.filter((change) => change.steps !== 0).slice(0, SHOWN);

// The two biggest moves of the best player at a position, as a bar left or right of the center with the size in points of five
export const ImpactBars = ({ changes }: { changes: PositionChange[] }) => {
	const shown = changed(changes);
	return shown.length === 0 ? (
		<Text tone="muted">{copy.trade.impact.none}</Text>
	) : (
		<>
			{shown.map((change) => (
				<ChangeLine
					key={change.pos}
					label={change.pos}
					bar={
						<DivergingBar
							value={change.steps}
							max={MAX_STEPS}
							tone={toneOf(change.steps)}
						/>
					}
					value={stepsText(change.steps)}
				/>
			))}
		</>
	);
};

export type PayrollScale = {
	domain: readonly [number, number];
	cap: number | undefined;
};

type Payroll = { before: number; after: number };

const inThousands = (millions: number) => millions * THOUSANDS_PER_MILLION;

export const payrollScale = (
	payrolls: Payroll[],
	cap: number | undefined,
): PayrollScale => ({
	domain: [
		0,
		Math.max(
			cap ?? 0,
			...payrolls.flatMap((p) => [inThousands(p.before), inThousands(p.after)]),
		) * DOMAIN_ROOM,
	],
	cap,
});

// Payroll after the deal against the salary cap, with a tick where it stood before, on one scale for every offer
export const PayrollBar = ({
	payroll,
	scale,
	label = copy.trade.deal.payrollAfter,
}: {
	payroll: Payroll;
	scale: PayrollScale;
	label?: string;
}) => {
	const after = inThousands(payroll.after);
	const over = scale.cap !== undefined && after > scale.cap;
	return (
		<BarFigure
			bar={
				<Bullet
					value={after}
					domain={scale.domain}
					target={scale.cap}
					targetLabel={copy.trade.cap.cap}
					markers={[
						{
							value: inThousands(payroll.before),
							label: copy.trade.cap.before,
						},
					]}
					tone={over ? "worse" : "accent"}
					label={label}
					format={money}
				/>
			}
			value={moneyMillions(payroll.after)}
		/>
	);
};
