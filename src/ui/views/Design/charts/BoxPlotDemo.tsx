import { median } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import { BoxPlot } from "@fne/ui";
import { Panel } from "@fne/ui";

const ROUNDS = [1, 2, 3, 4, 5, 6, 7] as const;
const PICKS_PER_ROUND = 32;
const AV_DOMAIN = [0, 80] as const;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const LCG_MODULUS = 2 ** 32;
const SUBJECT_AV: Record<number, number> = {
	1: 61,
	2: 34,
	3: 17,
	4: 9,
	5: 11,
	6: 3,
	7: 6,
};

const T = copy.designBoxPlot;

const randoms = (seed: number, count: number) => {
	let state = seed;
	return Array.from({ length: count }, () => {
		state = (state * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
		return state / LCG_MODULUS;
	});
};

const careerAv = (round: number) =>
	randoms(round * 7919, PICKS_PER_ROUND).map((r, i) => {
		const scale = 64 / (round * 1.35 + 0.4);
		const luck = r ** (1 + round / 4);
		return Math.round(2 + scale * luck * (1 - i / (PICKS_PER_ROUND * 2.5)));
	});

const ROWS = ROUNDS.map((round) => ({
	key: String(round),
	label: fill(T.round, { round }),
	values: careerAv(round),
	subject: SUBJECT_AV[round],
}));

export const BoxPlotDemo = () => (
	<>
		<Panel title={T.byRound.title} sub={T.byRound.sub} span={6}>
			<BoxPlot
				label={T.byRound.label}
				rows={ROWS}
				domain={AV_DOMAIN}
				format={String}
				head={{ label: T.head.round, box: T.head.box, value: T.head.median }}
				value={(row) => median(row.values)}
			/>
		</Panel>
		<Panel title={T.fullRange.title} sub={T.fullRange.sub} span={6}>
			<BoxPlot
				label={T.fullRange.label}
				rows={ROWS.map((row) => ({ ...row, muted: Number(row.key) > 4 }))}
				domain={AV_DOMAIN}
				format={String}
				whisker="minmax"
			/>
		</Panel>
	</>
);
