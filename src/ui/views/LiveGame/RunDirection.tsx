import { pct, signed, sum } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import type { TeamNum } from "@fne/football";
import { Panel, EmptyState } from "@fne/ui";
import { rusherLines, runsOf } from "../../util/matchCenter/breakdowns.ts";
import type { LaneSummary, Play } from "../../util/matchCenter/index.ts";
import { laneSummaries } from "../../util/matchCenter/summary.ts";
import { COLUMNS, LineTable } from "./LineTable.tsx";
import { Kpis } from "./Stats.tsx";
import { meanEpa, successShare } from "./filters.ts";
import { LANE_LABELS, EPA_DIGITS } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const LINE = ["TE", "LT", "LG", "C", "RG", "RT", "TE"];
const EXPLOSIVE_RUN = 10;
const SOLID_YPC = 3.5;
const STRONG_YPC = 6;

type Tone = "none" | "loss" | "flat" | "good" | "strong";

const TONES: [Tone, string][] = [
	["loss", copy.liveGame.rushing.tones.loss],
	["flat", copy.liveGame.rushing.tones.flat],
	["good", copy.liveGame.rushing.tones.good],
	["strong", copy.liveGame.rushing.tones.strong],
];

const ypc = (lane: LaneSummary) => (lane.att === 0 ? 0 : lane.yds / lane.att);

const toneOf = (lane: LaneSummary): Tone => {
	if (lane.att === 0) {
		return "none";
	}
	const v = ypc(lane);
	return v <= 0
		? "loss"
		: v < SOLID_YPC
			? "flat"
			: v < STRONG_YPC
				? "good"
				: "strong";
};

const laneTitle = (lane: LaneSummary) =>
	lane.att === 0
		? fill(copy.liveGame.rushing.laneNoCarries, {
				lane: LANE_LABELS[lane.lane][1],
			})
		: fill(copy.liveGame.rushing.laneSummary, {
				lane: LANE_LABELS[lane.lane][1],
				carries: countText(
					lane.att,
					copy.gameShared.units.carry,
					copy.gameShared.units.carries,
				),
				yards: lane.yds,
				pct: pct(lane.success / lane.att),
			});

const LaneMap = ({ lanes }: { lanes: readonly LaneSummary[] }) => (
	<div className="mc-lanemap">
		<div className="mc-lanetiles">
			{lanes.map((lane) => (
				<div
					key={lane.lane}
					className={`tile ${toneOf(lane)}`}
					title={laneTitle(lane)}
				>
					<b>{lane.att === 0 ? "–" : ypc(lane).toFixed(1)}</b>
					<small>{fill(copy.liveGame.rushing.attempts, { n: lane.att })}</small>
				</div>
			))}
		</div>
		<div className="mc-oline" aria-hidden>
			{LINE.map((pos, i) => (
				<span key={i}>{pos}</span>
			))}
		</div>
		<div className="mc-backs" aria-hidden>
			<span className="qb">{copy.liveGame.rushing.qb}</span>
			<span className="rb">{copy.liveGame.rushing.rb}</span>
		</div>
		<div className="ds-key mc-legend">
			<span className="mc-legend-title">{copy.terms.yardsPerCarry.label}</span>
			{TONES.map(([tone, label]) => (
				<span key={tone}>
					<i className={`mc-tone ${tone}`} />
					{label}
				</span>
			))}
		</div>
	</div>
);

const rushStats = (runs: readonly Play[]) => {
	const yards = sum(runs.map((p) => p.yards));
	const success = successShare(runs);
	const epa = meanEpa(runs);
	return [
		{
			label: copy.terms.rushingYards.label,
			value: yards,
			sub: fill(copy.liveGame.analytics.snapshotStats.carries, {
				n: runs.length,
			}),
		},
		{
			label: copy.terms.yardsPerCarry.label,
			value: runs.length === 0 ? "–" : (yards / runs.length).toFixed(1),
			tip: copy.liveGame.glossary.ypc,
		},
		{
			label: copy.gameShared.stats.explosiveRuns,
			value: runs.filter((p) => p.yards >= EXPLOSIVE_RUN).length,
			tip: copy.liveGame.glossary.explosiveRuns,
			sub: copy.liveGame.rushing.explosiveSub,
		},
		{
			label: copy.terms.successRate.label,
			value: success === undefined ? "–" : pct(success),
			tip: copy.liveGame.glossary.successRate,
			sub:
				epa === undefined
					? undefined
					: fill(copy.liveGame.rushing.epaSub, {
							epa: signed(epa, EPA_DIGITS),
						}),
		},
	];
};

export const RushingModule = ({
	plays,
	t,
}: {
	plays: readonly Play[];
	t: TeamNum;
}) => {
	const runs = runsOf(plays, t);
	return (
		<Panel
			title={copy.liveGame.rushing.title}
			tip={copy.liveGame.glossary.laneMap}
			meta={
				<>
					{countText(
						runs.length,
						copy.gameShared.units.carry,
						copy.gameShared.units.carries,
					)}
				</>
			}
		>
			{runs.length === 0 ? (
				<EmptyState>{copy.liveGame.rushing.noCarries}</EmptyState>
			) : (
				<div className={`mc-mod t${t}`}>
					<Kpis stats={rushStats(runs)} />
					<LaneMap lanes={laneSummaries(plays)[t]} />
					<div>
						<h3 className="mc-h3">{copy.liveGame.rushing.ballCarriers}</h3>
						<LineTable
							first={copy.terms.player.label}
							lines={rusherLines(plays, t)}
							empty={copy.liveGame.rushing.noCarries}
							columns={[
								COLUMNS.att,
								COLUMNS.yds,
								COLUMNS.ypc,
								COLUMNS.explosive,
								COLUMNS.success,
								COLUMNS.epa,
							]}
						/>
					</div>
				</div>
			)}
		</Panel>
	);
};
