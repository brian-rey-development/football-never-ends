import { pct, signed, sum } from "@fne/kernel";
import { EPA_DIGITS } from "./format.ts";
import { countText } from "../../../common/countText.ts";
import type { TeamNum } from "@fne/football";
import {
	EmptyState,
	FrontList,
	MatchHeading,
	MatchModule,
	ModulePair,
	Panel,
} from "@fne/ui";
import type { PersonnelLine } from "../../util/matchCenter/breakdowns.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import { Info } from "./Hint.tsx";
import { frontLines } from "./Personnel.tsx";
import { KeyValues, Kpis, type Stat } from "./Stats.tsx";
import { defenseSpots } from "./formation.ts";
import { meanEpa } from "./filters.ts";
import { copy, fill } from "../../copy.ts";

const EXPLOSIVE_RUN = 10;
const EXPLOSIVE_PASS = 20;
const DIAGRAM_W = 180;
const DIAGRAM_H = 74;
const LOS_Y = 62;
const YARD_PX = 3.6;
const SIDE_PAD = 10;
const DOT_R = 4;
const PACKAGE_BY_DBS: Record<string, string> = copy.liveGame.defense.packages;

const rate = (part: number, whole: number) =>
	whole === 0 ? "–" : pct(part / whole);

const perPlay = (plays: readonly Play[]) =>
	plays.length === 0
		? "–"
		: (sum(plays.map((p) => p.yards)) / plays.length).toFixed(1);

const epaText = (plays: readonly Play[]) => {
	const v = meanEpa(plays);
	return v === undefined ? "–" : signed(v, EPA_DIGITS);
};

const passStats = (dropbacks: readonly Play[]): Stat[] => {
	const attempts = dropbacks.filter((p) => p.kind === "pass");
	return [
		{
			label: copy.liveGame.defense.dropbacksFaced,
			value: dropbacks.length,
			tip: copy.liveGame.glossary.dropbacks,
		},
		{
			label: copy.liveGame.defense.completionRateAllowed,
			value: rate(
				attempts.filter((p) => p.pass?.complete).length,
				attempts.length,
			),
			tip: copy.liveGame.glossary.cmpPct,
		},
		{
			label: copy.terms.yardsPerAttempt.label,
			value: perPlay(attempts),
			tip: copy.liveGame.glossary.ypa,
		},
		{
			label: copy.liveGame.defense.completions20,
			value: attempts.filter((p) => p.yards >= EXPLOSIVE_PASS).length,
		},
		{
			label: copy.gameShared.stats.epaPerDropback,
			value: epaText(dropbacks),
			tip: copy.liveGame.glossary.epaPerDropback,
		},
	];
};

const runStats = (runs: readonly Play[]): Stat[] => [
	{ label: copy.liveGame.defense.carriesFaced, value: runs.length },
	{
		label: copy.terms.yardsPerCarry.label,
		value: perPlay(runs),
		tip: copy.liveGame.glossary.ypc,
	},
	{
		label: copy.gameShared.stats.stuffs,
		value: rate(runs.filter((p) => p.yards <= 0).length, runs.length),
		tip: copy.liveGame.glossary.stuffs,
	},
	{
		label: copy.liveGame.defense.runs10,
		value: runs.filter((p) => p.yards >= EXPLOSIVE_RUN).length,
	},
	{
		label: copy.gameShared.stats.epaPerCarry,
		value: epaText(runs),
		tip: copy.liveGame.glossary.epaPerCarry,
	},
];

const headline = (
	faced: readonly Play[],
	dropbacks: readonly Play[],
	runs: readonly Play[],
): Stat[] => {
	const sacks = dropbacks.filter((p) => p.kind === "sack").length;
	return [
		{
			label: copy.gameShared.stats.takeaways,
			value: faced.filter((p) => p.turnover).length,
			tip: copy.liveGame.glossary.takeaways,
		},
		{
			label: copy.gameShared.stats.sacks,
			value: sacks,
			tip: copy.liveGame.glossary.sackRate,
			sub: fill(copy.liveGame.defense.sackShare, {
				rate: rate(sacks, dropbacks.length),
			}),
		},
		{
			label: copy.liveGame.defense.yardsPerCarryAllowed,
			value: perPlay(runs),
			tip: copy.liveGame.glossary.ypc,
		},
		{
			label: copy.liveGame.defense.epaPerPlayAllowed,
			value: epaText(faced),
			tip: copy.liveGame.glossary.epaPerPlay,
		},
	];
};

const Diagram = ({ front }: { front: string }) => (
	<svg
		className="mc-front-svg"
		viewBox={`0 0 ${DIAGRAM_W} ${DIAGRAM_H}`}
		aria-hidden
	>
		<rect width={DIAGRAM_W} height={DIAGRAM_H} rx={4} className="turf" />
		<line className="los" x1={0} x2={DIAGRAM_W} y1={LOS_Y} y2={LOS_Y} />
		{defenseSpots(front).map((spot, i) => (
			<circle
				key={i}
				className={spot.role}
				cx={SIDE_PAD + spot.y * (DIAGRAM_W - 2 * SIDE_PAD)}
				cy={LOS_Y - spot.dx * YARD_PX}
				r={DOT_R}
			/>
		))}
	</svg>
);

const frontName = (key: string) =>
	`${key} ${PACKAGE_BY_DBS[key.split("-")[2] ?? ""] ?? ""}`.trim();

const Front = ({ line, total }: { line: PersonnelLine; total: number }) => (
	<li>
		<Diagram front={line.key} />
		<b>{frontName(line.key)}</b>
		<span>
			{fill(copy.liveGame.defense.frontShare, {
				pct: pct(line.plays / total),
				snaps: countText(line.plays, copy.gameShared.units.snap),
			})}
		</span>
		<small>
			{fill(copy.liveGame.defense.frontYards, {
				value: (line.yards / line.plays).toFixed(1),
				epa: signed(line.epa / line.plays, EPA_DIGITS),
			})}
		</small>
	</li>
);

export const DefenseModule = ({
	plays,
	t,
}: {
	plays: readonly Play[];
	t: TeamNum;
}) => {
	const faced = plays.filter((p) => p.t !== t);
	const dropbacks = faced.filter((p) => p.kind === "pass" || p.kind === "sack");
	const runs = faced.filter((p) => p.kind === "run");
	const fronts = frontLines(plays, t);
	const total = sum(fronts.map((l) => l.plays));
	return (
		<Panel
			title={copy.liveGame.defense.title}
			tip={copy.liveGame.glossary.untracked}
			meta={
				<>
					{fill(copy.liveGame.defense.snapsFaced, {
						n: dropbacks.length + runs.length,
					})}
				</>
			}
		>
			{dropbacks.length + runs.length === 0 ? (
				<EmptyState>{copy.liveGame.defense.noSnaps}</EmptyState>
			) : (
				<MatchModule side={t}>
					<Kpis stats={headline([...dropbacks, ...runs], dropbacks, runs)} />
					<ModulePair>
						<div>
							<MatchHeading>{copy.liveGame.defense.passDefense}</MatchHeading>
							<KeyValues stats={passStats(dropbacks)} />
						</div>
						<div>
							<MatchHeading>{copy.liveGame.defense.runDefense}</MatchHeading>
							<KeyValues stats={runStats(runs)} />
						</div>
					</ModulePair>
					{total === 0 ? null : (
						<div>
							<MatchHeading>
								{copy.liveGame.defense.fronts}{" "}
								<Info
									label={copy.liveGame.defense.fronts}
									tip={copy.liveGame.glossary.front}
								/>
							</MatchHeading>
							<FrontList>
								{fronts.map((line) => (
									<Front key={line.key} line={line} total={total} />
								))}
							</FrontList>
						</div>
					)}
				</MatchModule>
			)}
		</Panel>
	);
};
