import { signed } from "@fne/kernel";
import { PHASE, PHASE_TEXT } from "../../../common/constants.ts";
import { type ScheduleSummary } from "@fne/football";
import type { Phase } from "../../../common/types/phase.ts";
import {
	EntityHeader,
	type DetailPair,
	StatGrid,
	TeamMark,
	recordText,
	type StatItem,
	VisuallyHidden,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";
import type { Props } from "./types.ts";
import { money } from "../../components/domain/money.ts";

const STREAK_WORD = copy.leagueDashboard.header.streak;
const SINGLE_GAME = 1;

const streakText = (summary: ScheduleSummary) => {
	const { streak } = summary;
	if (!streak) {
		return undefined;
	}
	const word = STREAK_WORD[streak.outcome];
	return streak.length === SINGLE_GAME
		? fill(copy.leagueDashboard.header.streakOne, { word })
		: fill(copy.leagueDashboard.header.streakText, {
				word,
				n: streak.length,
			});
};

const gamesPlayed = (props: Props) => props.won + props.lost + props.tied;

const statOf = (props: Props, stat: string) =>
	props.teamStats.find((entry) => entry.stat === stat);

const rankNote = (rank: number | undefined) =>
	rank === undefined
		? undefined
		: fill(copy.leagueDashboard.header.rankNote, {
				rank: helpers.ordinal(rank),
			});

const perGameItem = (props: Props, stat: string, label: string): StatItem => {
	const entry = statOf(props, stat);
	return {
		label,
		value: entry ? entry.value.toFixed(1) : "",
		note: rankNote(entry?.rank),
	};
};

const differentialItem = (summary: ScheduleSummary): StatItem => ({
	label: copy.terms.pointDifferential.label,
	value: signed(summary.pointsFor - summary.pointsAgainst, 0),
	note: fill(copy.standings.summary.scoreNote, {
		pf: summary.pointsFor,
		pa: summary.pointsAgainst,
	}),
});

// Scoring and its league ranks are all zeros before the first game, so they wait for one
const scoringItems = (props: Props, summary: ScheduleSummary): StatItem[] =>
	gamesPlayed(props) === 0
		? []
		: [
				perGameItem(
					props,
					"ptsPerGame",
					copy.leagueDashboard.header.pointsPerGame,
				),
				perGameItem(
					props,
					"oppPtsPerGame",
					copy.leagueDashboard.header.pointsAllowed,
				),
				differentialItem(summary),
			];

type CapRules = { salaryCap: number; minPayroll: number };

// Under the salary floor the shortfall is the news, so it takes the alert color and says so in words
const payrollNote = (payroll: number, minPayroll: number) =>
	payroll < minPayroll ? (
		<span className="ds-alert-text">
			{fill(copy.leagueDashboard.header.belowFloor, {
				payroll: money(payroll),
				amount: money(minPayroll - payroll),
			})}
		</span>
	) : (
		fill(copy.leagueDashboard.header.payrollNote, { payroll: money(payroll) })
	);

const figures = (
	props: Props,
	summary: ScheduleSummary,
	rules: CapRules,
): StatItem[] => [
	...scoringItems(props, summary),
	{
		label: copy.terms.capSpace.label,
		value: money(rules.salaryCap - props.payroll),
		note: payrollNote(props.payroll, rules.minPayroll),
	},
];

const standingValue = (props: Props) =>
	fill(copy.leagueDashboard.header.standing, {
		rank: helpers.ordinal(props.rank),
		where:
			props.playoffsByConf !== false && props.confName
				? copy.leagueDashboard.header.conference
				: copy.leagueDashboard.header.league,
	});

// After the playoffs start, how far the team went says more than its seed
const standingFact = (props: Props): DetailPair =>
	props.playoffRoundsWon >= 0
		? { label: copy.terms.playoffs.label, value: props.roundsWonText }
		: {
				label: copy.leagueDashboard.header.labels.standing,
				value: standingValue(props),
			};

const divisionFacts = (props: Props): DetailPair[] =>
	props.confName && props.divName
		? [
				{
					label: copy.leagueDashboard.header.labels.division,
					value: fill(copy.leagueDashboard.header.division, {
						conf: props.confName,
						division: props.divName,
					}),
				},
			]
		: [];

const contextText = (season: number, phase: Phase, summary: ScheduleSummary) =>
	phase === PHASE.REGULAR_SEASON && summary.currentWeek !== undefined
		? fill(copy.leagueDashboard.header.regularWeek, {
				season,
				week: summary.currentWeek,
			})
		: `${season} ${PHASE_TEXT[phase]}`;

const recordNote = (props: Props, summary: ScheduleSummary) =>
	gamesPlayed(props) === 0
		? copy.leagueDashboard.header.noGamesYet
		: streakText(summary);

const RecordFigure = ({
	props,
	summary,
}: {
	props: Props;
	summary: ScheduleSummary;
}) => (
	<div className="ds-figure">
		<VisuallyHidden>{copy.leagueDashboard.header.record}</VisuallyHidden>
		<span className="ds-figure-value">
			{recordText(props.won, props.lost, props.tied)}
		</span>
		<span className="ds-figure-note">{recordNote(props, summary)}</span>
	</div>
);

const MastheadSummary = ({
	props,
	summary,
}: {
	props: Props;
	summary: ScheduleSummary;
}) => {
	const rules = useLocal(["salaryCap", "minPayroll"]);
	return <StatGrid items={figures(props, summary, rules)} />;
};

const useTeamLocal = () =>
	useLocal(["teamInfoCache", "userTid", "season", "phase"]);

const factsOf = (props: Props): DetailPair[] => [
	...divisionFacts(props),
	standingFact(props),
];

export const Masthead = ({
	props,
	summary,
}: {
	props: Props;
	summary: ScheduleSummary;
}) => {
	const { teamInfoCache, userTid, season, phase } = useTeamLocal();
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="lg" />}
			context={contextText(season, phase, summary)}
			title={`${props.region} ${props.name}`}
			facts={factsOf(props)}
			actions={<RecordFigure props={props} summary={summary} />}
			summary={<MastheadSummary props={props} summary={summary} />}
		/>
	);
};
