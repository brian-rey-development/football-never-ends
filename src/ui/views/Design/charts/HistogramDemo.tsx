import { clamp, median } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import { Histogram } from "@fne/ui";
import { Panel } from "@fne/ui";

const T = copy.designHistogram;

const PROSPECTS = 250;
const SEED = 20260;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const LCG_MODULUS = 2 ** 32;
const MEAN = 46;
const SPREAD = 13;
const MIN_VALUE = 5;
const MAX_VALUE = 99;
const SUBJECT_VALUE = 78;
const HEIGHT = 260;

const uniforms = (count: number) => {
	let state = SEED;
	return Array.from({ length: count }, () => {
		state = (state * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
		return (state + 1) / (LCG_MODULUS + 1);
	});
};

const normals = (count: number) => {
	const u = uniforms(count * 2);
	return Array.from({ length: count }, (_, i) => {
		const radius = Math.sqrt(-2 * Math.log(u[i * 2]!));
		return radius * Math.cos(2 * Math.PI * u[i * 2 + 1]!);
	});
};

const VALUES = normals(PROSPECTS).map((z) =>
	clamp(Math.round(MEAN + z * SPREAD), MIN_VALUE, MAX_VALUE),
);
const MEDIAN = median(VALUES)!;

export const HistogramDemo = () => (
	<Panel title={T.title} sub={fill(T.sub, { count: PROSPECTS })} span={6}>
		<Histogram
			label={fill(T.label, { count: PROSPECTS })}
			values={VALUES}
			domain={[0, 100]}
			subject={{
				value: SUBJECT_VALUE,
				label: fill(T.subject, { value: SUBJECT_VALUE }),
			}}
			reference={{ value: MEDIAN, label: fill(T.reference, { value: MEDIAN }) }}
			xTitle={T.xTitle}
			yTitle={copy.terms.players.label}
			format={String}
			height={HEIGHT}
		/>
	</Panel>
);
