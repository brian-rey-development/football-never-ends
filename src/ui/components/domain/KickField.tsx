import { pct } from "@fne/kernel";
import { copy } from "../../copy.ts";
import { Frame, linear } from "@fne/ui";

type KickZone = {
	label: string;
	from: number;
	to: number;
	made: number;
	att: number;
	leagueRate: number;
};

type Props = { zones: KickZone[]; height: number; label: string };

const MARGIN = { top: 34, right: 8, bottom: 26, left: 8 };
const FIELD_YARDS: readonly [number, number] = [65, 15];
const YARD_LINES = [60, 50, 40, 30, 20];
const FIVE_YARD_LINES = [60, 55, 50, 45, 40, 35, 30, 25, 20];
const BAR_SHARE = 0.16;
const TURF = "var(--turf-tint)";
const LINE = "var(--surface)";

const Turf = ({ x, height }: { x: (v: number) => number; height: number }) => (
	<g>
		<rect x={0} width={x(FIELD_YARDS[1])} height={height} fill={TURF} />
		{FIVE_YARD_LINES.map((yard) => (
			<line
				key={yard}
				x1={x(yard)}
				x2={x(yard)}
				y2={height}
				stroke={LINE}
				strokeWidth={yard % 10 === 0 ? 2 : 1}
			/>
		))}
		{YARD_LINES.map((yard) => (
			<text key={yard} x={x(yard)} y={height + 17} textAnchor="middle">
				{yard} {copy.viz.kickField.yard}
			</text>
		))}
	</g>
);

const Zone = ({
	zone,
	x,
	height,
}: {
	zone: KickZone;
	x: (v: number) => number;
	height: number;
}) => {
	const left = x(zone.to);
	const width = x(zone.from) - left;
	const rate = zone.att > 0 ? zone.made / zone.att : 0;
	const barWidth = width * BAR_SHARE;
	const bx = left + (width - barWidth) / 2;
	const y = linear([0, 1], [height, 0]);
	return (
		<g>
			<text
				className="ds-label"
				x={left + width / 2}
				y={-18}
				textAnchor="middle"
			>
				{zone.label}
			</text>
			<text className="ds-em" x={left + width / 2} y={-4} textAnchor="middle">
				{zone.att > 0
					? `${zone.made}/${zone.att}, ${pct(rate)}`
					: copy.viz.kickField.noAttempts}
			</text>
			{zone.att > 0 ? (
				<rect
					x={bx}
					y={y(rate)}
					width={barWidth}
					height={height - y(rate)}
					rx={2}
					fill="var(--accent)"
				/>
			) : null}
			<line
				x1={bx - 6}
				x2={bx + barWidth + 6}
				y1={y(zone.leagueRate)}
				y2={y(zone.leagueRate)}
				stroke="var(--ink)"
				strokeWidth={2}
			/>
		</g>
	);
};

export const KickField = ({ zones, height, label }: Props) => (
	<Frame height={height} label={label} margin={MARGIN}>
		{(plot) => {
			const x = linear(FIELD_YARDS, [0, plot.inner.width]);
			return (
				<>
					<Turf x={x} height={plot.inner.height} />
					{zones.map((zone) => (
						<Zone
							key={zone.label}
							zone={zone}
							x={x}
							height={plot.inner.height}
						/>
					))}
				</>
			);
		}}
	</Frame>
);
