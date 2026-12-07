import { copy, fill } from "../../copy.ts";
import { type FootballRoster, rangeLabel } from "@fne/football";
import { Text, recordText, type DetailPair } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { averageAge } from "./model.ts";
import { money } from "../../components/domain/money.ts";

export type TeamRecord = {
	won: number;
	lost: number;
	tied: number;
	rank: number | undefined;
	byConf: boolean;
};

const PAIRS = copy.roster.header.pairs;

const standing = (record: TeamRecord): DetailPair[] =>
	record.rank
		? [
				{
					label: PAIRS.standing,
					value: fill(
						record.byConf
							? copy.roster.header.rankConference
							: copy.roster.header.rankLeague,
						{ rank: helpers.ordinal(record.rank) },
					),
				},
			]
		: [];

const teamPairs = (
	roster: FootballRoster,
	record: TeamRecord,
): DetailPair[] => [
	{
		label: PAIRS.record,
		value: recordText(record.won, record.lost, record.tied),
	},
	...standing(record),
	{
		label: copy.roster.header.rosterSpots,
		value: fill(copy.roster.header.rosterSpotsValue, {
			count: roster.players.length,
			max: roster.maxRosterSize,
		}),
	},
	{
		label: copy.roster.header.averageAge,
		value: averageAge(roster.players).toFixed(1),
	},
	{
		label: copy.roster.header.teamRating,
		tip: copy.roster.header.teamRatingTip,
		value: rangeLabel(roster.teamRating),
	},
];

const floorPair = ({ cap }: FootballRoster): DetailPair[] =>
	cap.payroll < cap.minPayroll
		? [
				{
					label: copy.terms.minimumPayroll.label,
					value: (
						<Text tone="worse">
							{fill(copy.roster.header.belowFloor, {
								amount: money(cap.minPayroll - cap.payroll),
							})}
						</Text>
					),
				},
			]
		: [];

const capPairs = (roster: FootballRoster): DetailPair[] => {
	const { cap } = roster;
	const space = cap.salaryCap - cap.payroll;
	return [
		{
			label: copy.terms.capSpace.label,
			value: <Text tone={space < 0 ? "worse" : undefined}>{money(space)}</Text>,
		},
		{ label: copy.terms.payroll.label, value: money(cap.payroll) },
		{
			label: cap.hardCap
				? copy.roster.header.hardCap
				: copy.roster.header.softCap,
			value: money(cap.salaryCap),
		},
		...floorPair(roster),
	];
};

export const rosterFacts = (roster: FootballRoster, record: TeamRecord) => [
	teamPairs(roster, record),
	capPairs(roster),
];
