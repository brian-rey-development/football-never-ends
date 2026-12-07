import { pct, signed, sum } from "@fne/kernel";
import { EPA_DIGITS } from "./format.ts";
import { countText } from "../../../common/countText.ts";
import { useState } from "react";
import type { TeamNum, PassLocation } from "@fne/football";
import {
	EmptyState,
	KeyItem,
	MatchHeading,
	MatchKey,
	MatchModule,
	Panel,
} from "@fne/ui";
import { Frame, ChartTooltip, type ChartTip, RefLine } from "@fne/ui";
import { linear } from "@fne/ui";
import { depthLines, passesOf } from "../../util/matchCenter/breakdowns.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import { COLUMNS, LineTable } from "./LineTable.tsx";
import { Kpis, type Stat } from "./Stats.tsx";
import { meanEpa, successShare } from "./filters.ts";
import { describePlay } from "./feedText.ts";
import { copy, fill } from "../../copy.ts";

const HEIGHT = 320;
const MARGIN = { top: 10, right: 96, bottom: 50, left: 34 };
const LABEL_GAP = 12;
const MIN_AIR = -10;
const MIN_TOP = 30;
const MAX_TOP = 60;
const TICK = 10;
const SPREAD = 0.62;
const HASH_PRIME = 37;
const HASH_MOD = 101;
const DOT_R = 6;
const CROSS = 5;
const DIAMOND = 7;
const COLUMN_OF: Record<PassLocation, number> = {
	left: 0,
	middle: 1,
	right: 2,
};
const COLUMN_LABELS = [
	copy.liveGame.passing.sides.left,
	copy.liveGame.passing.sides.middle,
	copy.liveGame.passing.sides.right,
];
const BANDS: [number, number, string][] = [
	[MIN_AIR, 0, copy.liveGame.passing.bands.behind],
	[0, 10, copy.liveGame.passing.bands.short],
	[10, 20, copy.liveGame.passing.bands.intermediate],
	[20, MAX_TOP, copy.liveGame.passing.bands.deep],
];

// Stable horizontal spread inside the column, so a dot keeps its place as the game goes on
const jitter = (id: number) =>
	(((id * HASH_PRIME) % HASH_MOD) / HASH_MOD - 0.5) * SPREAD;

const Mark = ({ play, x, y }: { play: Play; x: number; y: number }) => {
	const pass = play.pass!;
	if (pass.intercepted) {
		return (
			<path
				className="int"
				d={`M${x},${y - DIAMOND}L${x + DIAMOND},${y}L${x},${y + DIAMOND}L${x - DIAMOND},${y}Z`}
			/>
		);
	}
	if (!pass.complete) {
		return (
			<path
				className="x"
				d={`M${x - CROSS},${y - CROSS}L${x + CROSS},${y + CROSS}M${x + CROSS},${y - CROSS}L${x - CROSS},${y + CROSS}`}
			/>
		);
	}
	return (
		<circle className={play.touchdown ? "c td" : "c"} cx={x} cy={y} r={DOT_R} />
	);
};

const topOf = (passes: readonly Play[]) =>
	Math.min(
		MAX_TOP,
		Math.max(
			MIN_TOP,
			Math.ceil(Math.max(0, ...passes.map((p) => p.pass!.airYds!)) / TICK) *
				TICK,
		),
	);

const sideTotal = (passes: readonly Play[], col: number) => {
	const own = passes.filter((p) => COLUMN_OF[p.pass!.loc ?? "middle"] === col);
	const done = own.filter((p) => p.pass!.complete);
	return own.length === 0
		? copy.liveGame.passing.noSideAttempts
		: fill(copy.liveGame.passing.sideTotal, {
				done: done.length,
				attempts: own.length,
				yards: sum(done.map((p) => p.yards)),
			});
};

type Scale = {
	y: (v: number) => number;
	width: number;
	height: number;
	top: number;
};

const Backdrop = ({ s }: { s: Scale }) => (
	<>
		{BANDS.filter(([lo]) => lo < s.top).map(([lo, hi, label], i) => (
			<g key={label}>
				<rect
					className={`band b${i}`}
					y={s.y(Math.min(hi, s.top))}
					width={s.width}
					height={s.y(lo) - s.y(Math.min(hi, s.top))}
				/>
				<text
					className="band-label"
					x={s.width + LABEL_GAP}
					y={(s.y(Math.min(hi, s.top)) + s.y(lo)) / 2}
					dy="0.32em"
				>
					{label}
				</text>
			</g>
		))}
		{[1, 2].map((i) => (
			<line
				key={i}
				className="col-line"
				x1={(i * s.width) / 3}
				x2={(i * s.width) / 3}
				y2={s.height}
			/>
		))}
		<RefLine x2={s.width} y1={s.y(0)} tone="ink" />
	</>
);

const Axes = ({ s, passes }: { s: Scale; passes: readonly Play[] }) => (
	<>
		{Array.from(
			{ length: (s.top - MIN_AIR) / TICK + 1 },
			(_, i) => MIN_AIR + i * TICK,
		).map((v) => (
			<text
				key={v}
				className="ds-tick"
				x={-8}
				y={s.y(v)}
				dy="0.32em"
				textAnchor="end"
			>
				{v}
			</text>
		))}
		{COLUMN_LABELS.map((label, i) => (
			<g
				key={label}
				transform={`translate(${((i + 0.5) * s.width) / 3},${s.height})`}
			>
				<text className="col" y={20} textAnchor="middle">
					{label}
				</text>
				<text className="col-sub" y={37} textAnchor="middle">
					{sideTotal(passes, i)}
				</text>
			</g>
		))}
	</>
);

const tipFor = (play: Play) => {
	const text = describePlay(play, [
		{ abbrev: "", region: "", name: "" },
		{ abbrev: "", region: "", name: "" },
	]);
	return (
		<>
			<b>{text?.title}</b>
			{fill(copy.liveGame.passing.airYards, { n: play.pass!.airYds! })}
			{play.epa === undefined
				? ""
				: fill(copy.liveGame.passing.tipEpa, {
						epa: signed(play.epa, EPA_DIGITS),
					})}
		</>
	);
};

const PassMap = ({ passes }: { passes: readonly Play[] }) => {
	const [tip, setTip] = useState<ChartTip | undefined>();
	const top = topOf(passes);
	return (
		<Frame
			height={HEIGHT}
			margin={MARGIN}
			label={copy.liveGame.passing.mapLabel}
			overlay={<ChartTooltip tip={tip} />}
		>
			{({ inner }) => {
				const s: Scale = {
					y: linear([MIN_AIR, top], [inner.height, 0]),
					width: inner.width,
					height: inner.height,
					top,
				};
				return (
					<g className="mc-pass">
						<Backdrop s={s} />
						<Axes s={s} passes={passes} />
						{passes.map((play) => {
							const cx =
								(COLUMN_OF[play.pass!.loc ?? "middle"] +
									0.5 +
									jitter(play.id)) *
								(s.width / 3);
							const cy = s.y(
								Math.max(MIN_AIR, Math.min(top, play.pass!.airYds!)),
							);
							return (
								<g
									key={play.id}
									onMouseEnter={() =>
										setTip({
											left: MARGIN.left + cx,
											top: MARGIN.top + cy,
											content: tipFor(play),
										})
									}
									onMouseLeave={() => setTip(undefined)}
								>
									<Mark play={play} x={cx} y={cy} />
								</g>
							);
						})}
					</g>
				);
			}}
		</Frame>
	);
};

const rateOf = (part: number, whole: number) =>
	whole === 0 ? "–" : pct(part / whole);

const sackText = (n: number) =>
	fill(copy.liveGame.passing.sacksTaken, {
		count: countText(n, copy.gameShared.units.sack),
	});

const passStats = (plays: readonly Play[], t: TeamNum): Stat[] => {
	const dropbacks = plays.filter(
		(p) => p.t === t && (p.kind === "pass" || p.kind === "sack"),
	);
	const attempts = passesOf(plays, t);
	const done = attempts.filter((p) => p.pass?.complete);
	const yards = sum(done.map((p) => p.yards));
	const air = attempts.flatMap((p) =>
		p.pass?.airYds === undefined ? [] : [p.pass.airYds],
	);
	const epa = meanEpa(dropbacks);
	const success = successShare(dropbacks);
	const ints = attempts.filter((p) => p.pass?.intercepted).length;
	return [
		{
			label: copy.liveGame.passing.completions,
			value: `${done.length}/${attempts.length}`,
			tip: copy.liveGame.glossary.cmpPct,
			sub: fill(copy.liveGame.passing.completionsSub, {
				rate: rateOf(done.length, attempts.length),
				ints,
			}),
		},
		{
			label: copy.terms.passingYards.label,
			value: yards,
			tip: copy.liveGame.glossary.ypa,
			sub: fill(copy.liveGame.passing.perAttempt, {
				n: attempts.length === 0 ? "–" : (yards / attempts.length).toFixed(1),
			}),
		},
		{
			label: copy.liveGame.columns.adot,
			value: air.length === 0 ? "–" : (sum(air) / air.length).toFixed(1),
			tip: copy.liveGame.glossary.adot,
			sub: sackText(dropbacks.filter((p) => p.kind === "sack").length),
		},
		{
			label: copy.gameShared.stats.epaPerDropback,
			value: epa === undefined ? "–" : signed(epa, EPA_DIGITS),
			tip: copy.liveGame.glossary.epaPerDropback,
			sub:
				success === undefined
					? undefined
					: fill(copy.liveGame.analytics.snapshotStats.successRate, {
							pct: pct(success),
						}),
		},
	];
};

const Legend = () => (
	<MatchKey>
		<KeyItem kind="dot" color="var(--mc-team)">
			{copy.liveGame.passing.legend.complete}
		</KeyItem>
		<KeyItem kind="cross">{copy.liveGame.passing.legend.incomplete}</KeyItem>
		<KeyItem kind="diamond" color="var(--loss)">
			{copy.liveGame.passing.legend.interception}
		</KeyItem>
		<KeyItem kind="ring" color="var(--mc-team)">
			{copy.liveGame.passing.legend.touchdown}
		</KeyItem>
	</MatchKey>
);

export const PassingModule = ({
	plays,
	t,
}: {
	plays: readonly Play[];
	t: TeamNum;
}) => {
	const passes = passesOf(plays, t).filter((p) => p.pass?.airYds !== undefined);
	return (
		<Panel
			title={copy.liveGame.passing.title}
			tip={copy.liveGame.glossary.passMap}
			meta={<>{countText(passes.length, copy.gameShared.units.attempt)}</>}
		>
			{passes.length === 0 ? (
				<EmptyState>{copy.liveGame.passing.noAttempts}</EmptyState>
			) : (
				<MatchModule side={t}>
					<Kpis stats={passStats(plays, t)} />
					<div>
						<PassMap passes={passes} />
						<Legend />
					</div>
					<div>
						<MatchHeading>{copy.liveGame.passing.byDepth}</MatchHeading>
						<LineTable
							first={copy.liveGame.passing.depth}
							lines={depthLines(plays, t)}
							empty={copy.liveGame.passing.noAttempts}
							columns={[
								COLUMNS.cmpAtt,
								COLUMNS.yds,
								COLUMNS.cmpPct,
								COLUMNS.epa,
							]}
						/>
					</div>
				</MatchModule>
			)}
		</Panel>
	);
};
