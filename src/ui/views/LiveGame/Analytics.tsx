import { pct, signed, sum } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import { useState } from "react";
import type { TeamNum } from "@fne/football";
import type { MatchState, Play } from "../../util/matchCenter/index.ts";
import { DefenseModule } from "./Defense.tsx";
import { PassingModule } from "./PassingChart.tsx";
import { PersonnelModule } from "./Personnel.tsx";
import { RushingModule } from "./RunDirection.tsx";
import { Kpis, type Stat } from "./Stats.tsx";
import { TeamToggle } from "./TeamToggle.tsx";
import {
	filterPlays,
	isSnap,
	meanEpa,
	PERIODS,
	SITUATIONS,
	successShare,
	type Filters,
	type PeriodKey,
	type SituationKey,
} from "./filters.ts";
import { type TeamLabel, EPA_DIGITS } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const yardsOf = (plays: readonly Play[]) => sum(plays.map((p) => p.yards));

const snapshot = (plays: readonly Play[], t: TeamNum): Stat[] => {
	const snaps = plays.filter((p) => p.t === t && isSnap(p));
	const passes = snaps.filter((p) => p.kind === "pass");
	const runs = snaps.filter((p) => p.kind === "run");
	const taken = plays.filter((p) => p.t !== t && p.turnover);
	const epa = meanEpa(snaps);
	const success = successShare(snaps);
	return [
		{
			label: copy.gameShared.stats.totalYards,
			value: yardsOf(snaps),
			sub: countText(snaps.length, copy.gameShared.units.play),
		},
		{
			label: copy.terms.yardsPerPlay.label,
			value:
				snaps.length === 0 ? "–" : (yardsOf(snaps) / snaps.length).toFixed(1),
			tip: copy.liveGame.glossary.yardsPerPlay,
			sub:
				success === undefined
					? undefined
					: fill(copy.liveGame.analytics.snapshotStats.successRate, {
							pct: pct(success),
						}),
		},
		{
			label: copy.terms.passingYards.label,
			value: yardsOf(snaps.filter((p) => p.kind !== "run")),
			tip: copy.liveGame.glossary.passingYards,
			sub: fill(copy.liveGame.analytics.snapshotStats.completions, {
				done: passes.filter((p) => p.pass?.complete).length,
				attempts: passes.length,
			}),
		},
		{
			label: copy.terms.rushingYards.label,
			value: yardsOf(runs),
			sub: fill(copy.liveGame.analytics.snapshotStats.carries, {
				n: runs.length,
			}),
		},
		{
			label: copy.gameShared.stats.epaPerPlay,
			value: epa === undefined ? "–" : signed(epa, EPA_DIGITS),
			tip: copy.liveGame.glossary.epaPerPlay,
			sub: copy.liveGame.analytics.snapshotStats.expectedPoints,
		},
		{
			label: copy.gameShared.stats.takeaways,
			value: taken.length,
			tip: copy.liveGame.glossary.takeaways,
			sub: fill(copy.liveGame.analytics.snapshotStats.turnoverSplit, {
				ints: taken.filter((p) => p.pass?.intercepted).length,
				fumbles: taken.filter((p) => !p.pass?.intercepted).length,
			}),
		},
	];
};

const Select = <K extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: K;
	options: readonly [K, string][];
	onChange: (value: K) => void;
}) => (
	<select
		className="mc-select"
		aria-label={label}
		value={value}
		onChange={(e) => onChange(e.currentTarget.value as K)}
	>
		{options.map(([key, text]) => (
			<option key={key} value={key}>
				{text}
			</option>
		))}
	</select>
);

const filterText = (filters: Filters) =>
	[PERIODS, SITUATIONS]
		.map(
			(list, i) =>
				list.find(
					([k]) => k === (i === 0 ? filters.period : filters.situation),
				)?.[1],
		)
		.join(" · ");

export const Analytics = ({
	state,
	teams,
	focus,
	numPeriods,
	through,
}: {
	state: MatchState;
	teams: readonly [TeamLabel, TeamLabel];
	focus: TeamNum;
	numPeriods: number;
	through: string | undefined;
}) => {
	const [t, setT] = useState<TeamNum>(focus);
	const [filters, setFilters] = useState<Filters>({
		period: "all",
		situation: "all",
	});
	const plays = filterPlays(state.plays, filters, numPeriods);
	const hasOvertime = state.plays.some((p) => p.quarter > numPeriods);
	return (
		<div className="mc-analytics">
			<header className="mc-an-head">
				<div>
					<h2>{copy.liveGame.matchCenter.tabs.analytics}</h2>
					<p>
						{teams[t].region} {teams[t].name} · {filterText(filters)}
						{through ? ` · ${through}` : ""}
					</p>
				</div>
				<div className="mc-an-controls">
					<Select<PeriodKey>
						label={copy.liveGame.analytics.period}
						value={filters.period}
						options={PERIODS.filter(([k]) => k !== "ot" || hasOvertime)}
						onChange={(period) => setFilters({ ...filters, period })}
					/>
					<Select<SituationKey>
						label={copy.liveGame.analytics.situation}
						value={filters.situation}
						options={SITUATIONS}
						onChange={(situation) => setFilters({ ...filters, situation })}
					/>
					<TeamToggle teams={teams} t={t} onChange={setT} />
				</div>
			</header>
			<section
				className={`mc-surface mc-snapshot t${t}`}
				aria-label={copy.liveGame.analytics.snapshot}
			>
				<Kpis stats={snapshot(plays, t)} size="lg" />
			</section>
			<div className="mc-modules">
				<PassingModule plays={plays} t={t} />
				<RushingModule plays={plays} t={t} />
				<PersonnelModule plays={plays} t={t} />
				<DefenseModule plays={plays} t={t} />
			</div>
		</div>
	);
};
