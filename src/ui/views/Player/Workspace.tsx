import { type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { Grid, GridColumn, Panel, StatGrid, Tip, type StatItem } from "@fne/ui";
import {
	type FootballProfile,
	type ProfileRating,
	rangeLabel,
} from "@fne/football";
import { UNKNOWN_POT_TITLE } from "../../components/ScoutingReport.tsx";
import { ScoutingAssessment } from "./Assessment.tsx";
import { PositionEvaluation } from "./Evaluation.tsx";
import { ScoutingDepartment, type ScoutingSummary } from "./Reports.tsx";
import { ratingName } from "./Scouting.tsx";
import { EvaluationUncertainty } from "./Uncertainty.tsx";
import { evidenceSource, sourceName, type EvidenceSource } from "./evidence.ts";

const S = copy.player.scouting;
const FACT_COLUMNS = 3;

const widest = (ratings: ProfileRating[]) =>
	ratings.reduce<ProfileRating | undefined>(
		(best, r) => (!best || r.hi - r.lo > best.hi - best.lo ? r : best),
		undefined,
	);

const rangeValue = (range: Range | undefined) =>
	range ? (
		rangeLabel(range)
	) : (
		<Tip tip={UNKNOWN_POT_TITLE}>{copy.scouting.notEvaluated}</Tip>
	);

const leastCertain = (profile: FootballProfile): StatItem[] => {
	const loosest = widest(profile.ratingGroups.flatMap((g) => g.ratings));
	return loosest
		? [
				{
					label: S.highestUncertainty,
					tip: S.leastCertainTip,
					value: ratingName(loosest.key),
					note: fill(S.rangeNote, { range: rangeLabel(loosest) }),
				},
			]
		: [];
};

// With no report of its own the organization has only the league's read, so that is the range shown and named
const facts = (
	profile: FootballProfile,
	source: EvidenceSource,
): StatItem[] => {
	const ranges = source === "consensus" ? profile.market : profile;
	const note = sourceName(source);
	return [
		{ label: S.estimatedAbility, value: rangeValue(ranges.ovr), note },
		{
			label: S.estimatedPotential,
			value: rangeValue(ranges.pot),
			note: ranges.pot ? note : undefined,
		},
		...leastCertain(profile),
	];
};

// The evaluation first, then what the department can do about it: the attributes with their ranges against the starter, the uncertainty they carry, and the request that narrows them
export const ScoutingWorkspace = ({
	profile,
	summary,
	pid,
}: {
	profile: FootballProfile;
	summary: ScoutingSummary;
	pid: number;
}) => {
	const source = evidenceSource(summary);
	return (
		<Grid>
			<Panel span={12}>
				<div className="sw-facts">
					<StatGrid items={facts(profile, source)} columns={FACT_COLUMNS} />
				</div>
			</Panel>
			<ScoutingAssessment profile={profile} source={source} />
			<PositionEvaluation profile={profile} source={source} span={7} />
			<GridColumn span={5}>
				<ScoutingDepartment summary={summary} pid={pid} />
				<EvaluationUncertainty profile={profile} source={source} />
			</GridColumn>
		</Grid>
	);
};
