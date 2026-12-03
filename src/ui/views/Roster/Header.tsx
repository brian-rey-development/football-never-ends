import { copy, fill } from "../../copy.ts";
import { NoteLine } from "../../components/NoteDialog.tsx";
import type { ReactNode } from "react";
import {
	type FootballRoster,
	type RosterSide,
	type RosterSlot,
	rangeLabel,
} from "@fne/football";
import {
	CountStrip,
	Divider,
	EntityHeader,
	Stack,
	StatGrid,
	TeamMark,
	Tip,
	recordText,
	type CountItem,
	type DetailPair,
	type EntityBrand,
	type MarkTeam,
	type StatItem,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { averageAge } from "./model.ts";
import { money } from "../../components/domain/money.ts";

type TeamRecord = {
	won: number;
	lost: number;
	tied: number;
	rank: number | undefined;
	byConf: boolean;
};

const SIDES: { id: RosterSide; label: string }[] = [
	{ id: "offense", label: copy.players.shared.sides.offense },
	{ id: "defense", label: copy.players.shared.sides.defense },
	{ id: "special", label: copy.players.shared.sides.special },
];

const capItem = ({ cap }: FootballRoster): StatItem => {
	const space = cap.salaryCap - cap.payroll;
	return {
		label: copy.terms.capSpace.label,
		value: (
			<span className={space < 0 ? "ds-loss" : undefined}>{money(space)}</span>
		),
		note: fill(
			cap.hardCap ? copy.roster.header.hardCap : copy.roster.header.softCap,
			{ amount: money(cap.salaryCap) },
		),
	};
};

// Under the salary floor the shortfall is the news, so it takes the alert color and says so in words
const payrollNote = (payroll: number, floor: number) =>
	payroll < floor ? (
		<span className="ds-alert-text">
			{fill(copy.roster.header.belowFloor, { amount: money(floor - payroll) })}
		</span>
	) : (
		fill(copy.roster.header.minimum, { amount: money(floor) })
	);

const summaryItems = (roster: FootballRoster): StatItem[] => [
	{
		label: copy.roster.header.rosterSpots,
		value: fill(copy.roster.header.rosterSpotsValue, {
			count: roster.players.length,
			max: roster.maxRosterSize,
		}),
		note: fill(copy.roster.header.open, {
			count: Math.max(0, roster.maxRosterSize - roster.players.length),
		}),
	},
	{
		label: copy.roster.header.averageAge,
		value: averageAge(roster.players).toFixed(1),
	},
	{
		label: copy.roster.header.teamRating,
		value: (
			<Tip tip={copy.roster.header.teamRatingTip}>
				{rangeLabel(roster.teamRating)}
			</Tip>
		),
		note: copy.roster.header.outOf100,
	},
	{
		label: copy.players.shared.payroll,
		value: money(roster.cap.payroll),
		note: payrollNote(roster.cap.payroll, roster.cap.minPayroll),
	},
	capItem(roster),
];

const countItem = (slot: RosterSlot): CountItem => ({
	id: slot.pos,
	label: slot.pos,
	count: slot.count,
	target: slot.target,
});

const compositionGroups = (slots: RosterSlot[]) =>
	SIDES.map((side) => ({
		id: side.id,
		label: side.label,
		items: slots.filter((slot) => slot.side === side.id).map(countItem),
	}));

const PAIRS = copy.roster.header.pairs;

const recordPairs = (record: TeamRecord): DetailPair[] => [
	{
		label: PAIRS.record,
		value: recordText(record.won, record.lost, record.tied),
	},
	...(record.rank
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
		: []),
];

const brandOf = (
	team: MarkTeam,
	colors: readonly string[] | undefined,
): EntityBrand | undefined =>
	colors && colors.length > 0 ? { colors, watermark: team.abbrev } : undefined;

export const RosterHeader = ({
	roster,
	team,
	title,
	record,
	activePos,
	onPos,
	tabs,
	actions,
	note,
	colors,
}: {
	roster: FootballRoster;
	team: MarkTeam;
	title: string;
	record: TeamRecord;
	activePos: string | undefined;
	onPos: (pos: string) => void;
	tabs: ReactNode;
	actions: ReactNode;
	note?: string;
	colors?: readonly string[];
}) => (
	<EntityHeader
		brand={brandOf(team, colors)}
		media={<TeamMark team={team} size="xl" />}
		context={copy.roster.context}
		title={title}
		facts={[recordPairs(record)]}
		extra={
			note ? (
				<p className="ds-entity-note">
					<NoteLine note={note} />
				</p>
			) : undefined
		}
		actions={actions}
		summary={
			<Stack gap="md">
				<StatGrid items={summaryItems(roster)} />
				<Divider />
				<CountStrip
					label={copy.roster.header.compositionLabel}
					groups={compositionGroups(roster.slots)}
					active={activePos}
					onSelect={onPos}
				/>
			</Stack>
		}
		tabs={tabs}
	/>
);
