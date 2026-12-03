import { signed, meanOr } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import { Table, Panel, type Column } from "@fne/ui";
import { Density } from "@fne/ui";

type Quarterback = { name: string; epa: number };

const LEAGUE_SIZE = 48;
const SPREAD = 0.3;
const CENTER = 0.02;
const DOMAIN = [-0.25, 0.3] as const;
const LEAGUE_AVERAGE = 0.03;
const MODULUS = 97;
const PRIMES = [31, 53, 79] as const;

const unit = (i: number, prime: number) => ((i * prime) % MODULUS) / MODULUS;

const LEAGUE: number[] = Array.from({ length: LEAGUE_SIZE }, (_, i) => {
	const average = meanOr(
		PRIMES.map((p) => unit(i, p)),
		0,
	);
	return CENTER + SPREAD * (average - 0.5);
});

const QUARTERBACKS: Quarterback[] = [
	{ name: "Caleb Hart", epa: 0.12 },
	{ name: "Jordan Pierce", epa: 0.02 },
	{ name: "Mason Reed", epa: -0.09 },
];

const T = copy.designDensity;

const epaText = (v: number) => signed(v, 2);

const COLUMNS: Column<Quarterback>[] = [
	{ key: "name", label: T.quarterback, align: "left", cell: (r) => r.name },
	{
		key: "curve",
		label: T.curve,
		align: "left",
		cell: (r) => (
			<Density
				values={LEAGUE}
				domain={DOMAIN}
				label={T.label}
				subject={{
					value: r.epa,
					label: fill(T.subject, { name: r.name, value: epaText(r.epa) }),
				}}
				reference={LEAGUE_AVERAGE}
			/>
		),
	},
	{ key: "epa", label: T.epaPlay, cell: (r) => epaText(r.epa) },
];

export const DensityDemo = () => (
	<Panel title={T.title} meta={T.meta} span={8} flush>
		<Table
			columns={COLUMNS}
			rows={QUARTERBACKS}
			rowKey={(r) => r.name}
			isSubject={(r) => r.name === "Caleb Hart"}
		/>
	</Panel>
);
