import { signed } from "@fne/kernel";
import { PHASE, PHASE_TEXT } from "../../../common/constants.ts";
import { type ScheduleSummary } from "@fne/football";
import type { Phase } from "../../../common/types/phase.ts";
import {
	Metric,
	TeamMark,
	Text,
	recordText,
	teamAccentVars,
	type DetailPair,
	type LayoutHeader,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";
import type { Props } from "./types.ts";
import { money } from "../../components/domain/money.ts";

const TEXT = copy.leagueDashboard.header;
const SINGLE_GAME = 1;
const PER_GAME_DIGITS = 1;

const streakText = (summary: ScheduleSummary) => {
	const { streak } = summary;
	if (!streak) {
		return undefined;
	}
	const word = TEXT.streak[streak.outcome];
	return streak.length === SINGLE_GAME
		? fill(TEXT.streakOne, { word })
		: fill(TEXT.streakText, { word, n: streak.length });
};

const gamesPlayed = (props: Props) => props.won + props.lost + props.tied;

const PerGame = ({
	props,
	stat,
	label,
	higherIsBetter,
}: {
	props: Props;
	stat: string;
	label: string;
	higherIsBetter: boolean;
}) => {
	const entry = props.teamStats.find((e) => e.stat === stat);
	if (!entry) {
		return null;
	}
	const diff = entry.value - entry.avg;
	return (
		<Metric
			label={label}
			value={entry.value.toFixed(PER_GAME_DIGITS)}
			rank={{ rank: entry.rank, count: entry.count, group: TEXT.teams }}
			average={{ diff, text: signed(diff, PER_GAME_DIGITS), higherIsBetter }}
		/>
	);
};

const recordNote = (props: Props, summary: ScheduleSummary) =>
	gamesPlayed(props) === 0
		? TEXT.noGamesYet
		: fill(TEXT.differential, {
				diff: signed(summary.pointsFor - summary.pointsAgainst, 0),
			});

// Under the salary floor the shortfall is the news, so it takes the alert color and says so in words
const CapSpace = ({ props }: { props: Props }) => {
	const { salaryCap, minPayroll } = useLocal(["salaryCap", "minPayroll"]);
	const below = props.payroll < minPayroll;
	return (
		<Metric
			label={copy.terms.capSpace.label}
			value={money(salaryCap - props.payroll)}
			note={
				below ? (
					<Text tone="alert">
						{fill(TEXT.belowFloor, {
							payroll: money(props.payroll),
							amount: money(minPayroll - props.payroll),
						})}
					</Text>
				) : (
					fill(TEXT.payrollNote, { payroll: money(props.payroll) })
				)
			}
		/>
	);
};

// The season so far in figures, each with its rank and its distance from the league average. Scoring waits for the first game, since its ranks are all ties before it
export const figuresOf = (props: Props, summary: ScheduleSummary) => [
	<Metric
		key="record"
		label={TEXT.record}
		value={recordText(props.won, props.lost, props.tied)}
		note={recordNote(props, summary)}
	/>,
	...(gamesPlayed(props) === 0
		? []
		: [
				<PerGame
					key="for"
					props={props}
					stat="ptsPerGame"
					label={TEXT.pointsPerGame}
					higherIsBetter
				/>,
				<PerGame
					key="against"
					props={props}
					stat="oppPtsPerGame"
					label={TEXT.pointsAllowed}
					higherIsBetter={false}
				/>,
			]),
	<CapSpace key="cap" props={props} />,
];

const standingValue = (props: Props) =>
	fill(TEXT.standing, {
		rank: helpers.ordinal(props.rank),
		where:
			props.playoffsByConf !== false && props.confName
				? TEXT.conference
				: TEXT.league,
	});

// After the playoffs start, how far the team went says more than its seed
const standingFact = (props: Props): DetailPair =>
	props.playoffRoundsWon >= 0
		? { label: copy.terms.playoffs.label, value: props.roundsWonText }
		: { label: TEXT.labels.standing, value: standingValue(props) };

const divisionFacts = (props: Props): DetailPair[] =>
	props.confName && props.divName
		? [
				{
					label: TEXT.labels.division,
					value: fill(TEXT.division, {
						conf: props.confName,
						division: props.divName,
					}),
				},
			]
		: [];

const streakFacts = (summary: ScheduleSummary): DetailPair[] => {
	const streak = streakText(summary);
	return streak ? [{ label: TEXT.labels.streak, value: streak }] : [];
};

const contextText = (season: number, phase: Phase, summary: ScheduleSummary) =>
	phase === PHASE.REGULAR_SEASON && summary.currentWeek !== undefined
		? fill(TEXT.regularWeek, { season, week: summary.currentWeek })
		: `${season} ${PHASE_TEXT[phase]}`;

// The team's identity, where the season stands and its place in the race, on the team's accent
export const useHeader = (
	props: Props,
	summary: ScheduleSummary,
): LayoutHeader => {
	const { teamInfoCache, userTid, season, phase } = useLocal([
		"teamInfoCache",
		"userTid",
		"season",
		"phase",
	]);
	const info = teamInfoCache[userTid];
	return {
		title: `${props.region} ${props.name}`,
		context: contextText(season, phase, summary),
		media: <TeamMark team={markOfInfo(info)} size="lg" />,
		facts: [
			...divisionFacts(props),
			standingFact(props),
			...streakFacts(summary),
		],
		accent: teamAccentVars(info?.colors ?? []),
	};
};
