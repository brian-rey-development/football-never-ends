import type { BarTone } from "../data/Bars.tsx";
import type { Domain } from "./scale.ts";
import clsx from "clsx";
import { percentOf } from "./scale.ts";
import { markerPlaces } from "./bulletMath.ts";

export type BulletMarker = { value: number; label: string };

const MAX_SHADE = 3;

const TONE_CLASS: Record<BarTone, string> = {
	accent: "ds-bullet-accent",
	grey: "ds-bullet-grey",
	better: "ds-bullet-better",
	worse: "ds-bullet-worse",
};

const shadeOf = (index: number, count: number) =>
	count < 2 ? MAX_SHADE : Math.round((index * MAX_SHADE) / (count - 1));

const bandEdges = (bands: readonly number[], domain: Domain) => {
	const inside = [...bands]
		.filter((edge) => edge > domain[0] && edge < domain[1])
		.sort((a, b) => a - b);
	return [domain[0], ...inside, domain[1]];
};

const titleOf = (
	label: string,
	value: number,
	format: (v: number) => string,
	markers: readonly BulletMarker[],
	target: { value: number; label?: string } | undefined,
) =>
	[
		`${label}: ${format(value)}`,
		...(target ? [`${target.label ?? ""} ${format(target.value)}`.trim()] : []),
		...markers.map((m) => `${m.label} ${format(m.value)}`),
	].join(", ");

const Bands = ({
	bands,
	domain,
}: {
	bands: readonly number[];
	domain: Domain;
}) => {
	const edges = bandEdges(bands, domain);
	const count = edges.length - 1;
	return (
		<>
			{edges.slice(0, -1).map((edge, index) => {
				const left = percentOf(edge, domain);
				return (
					<u
						key={`${edge}-${index}`}
						className={`ds-bullet-band-${shadeOf(index, count)}`}
						style={{
							left: `${left}%`,
							width: `${percentOf(edges[index + 1]!, domain) - left}%`,
						}}
					/>
				);
			})}
		</>
	);
};

const ANCHOR_CLASS = {
	start: "ds-bullet-start",
	middle: undefined,
	end: "ds-bullet-end",
} as const;

const MarkerLabels = ({
	markers,
	domain,
}: {
	markers: readonly BulletMarker[];
	domain: Domain;
}) => {
	const lefts = markers.map((marker) => percentOf(marker.value, domain));
	const places = markerPlaces(lefts);
	const twoRows = places.some((place) => place.row === 1);
	return (
		<span
			className={clsx("ds-bullet-labels", twoRows && "ds-bullet-labels-2")}
			aria-hidden="true"
		>
			{markers.map((marker, i) => (
				<span
					key={marker.label}
					className={clsx(
						ANCHOR_CLASS[places[i]!.anchor],
						places[i]!.row === 1 && "ds-bullet-row-2",
					)}
					style={{ left: `${lefts[i]}%` }}
				>
					{marker.label}
				</span>
			))}
		</span>
	);
};

const BulletTrack = ({
	value,
	domain,
	bands,
	target,
	markers,
	tone,
}: {
	value: number;
	domain: Domain;
	bands: readonly number[];
	target: number | undefined;
	markers: readonly BulletMarker[];
	tone: BarTone;
}) => (
	<span className="ds-bullet-track">
		<Bands bands={bands} domain={domain} />
		<i
			className={TONE_CLASS[tone]}
			style={{ width: `${percentOf(value, domain)}%` }}
		/>
		{value > domain[1] ? <s className={TONE_CLASS[tone]} /> : null}
		{markers.map((marker) => (
			<em
				key={marker.label}
				style={{ left: `${percentOf(marker.value, domain)}%` }}
			/>
		))}
		{target === undefined ? null : (
			<b style={{ left: `${percentOf(target, domain)}%` }} />
		)}
	</span>
);

// One amount against a target and its qualitative ranges, after Stephen Few: payroll against floor, cap and tax, roster count against need. The thin bar is the value, the tall tick the target, dashed ticks the named thresholds
export const Bullet = ({
	value,
	domain,
	bands = [],
	target,
	targetLabel,
	markers = [],
	showMarkerLabels,
	tone = "accent",
	label,
	format = String,
}: {
	value: number;
	domain: Domain;
	bands?: readonly number[];
	target?: number;
	targetLabel?: string;
	markers?: readonly BulletMarker[];
	showMarkerLabels?: boolean;
	tone?: BarTone;
	label: string;
	format?: (v: number) => string;
}) => {
	const title = titleOf(
		label,
		value,
		format,
		markers,
		target === undefined ? undefined : { value: target, label: targetLabel },
	);
	return (
		<span className="ds-bullet" role="img" aria-label={title} title={title}>
			<BulletTrack
				value={value}
				domain={domain}
				bands={bands}
				target={target}
				markers={markers}
				tone={tone}
			/>
			{showMarkerLabels && markers.length > 0 ? (
				<MarkerLabels markers={markers} domain={domain} />
			) : null}
		</span>
	);
};
