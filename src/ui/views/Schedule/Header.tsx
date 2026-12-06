import { signed } from "@fne/kernel";
import type { ReactNode } from "react";
import type { ScheduleSummary } from "@fne/football";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import {
	Cluster,
	EntityHeader,
	Stack,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { rateText, recordText, winRate } from "./format.ts";
import { OutcomeLetter } from "./Outcome.tsx";
import { Timeline } from "./Timeline.tsx";
import type { TeamInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";

const LastFive = ({ summary }: { summary: ScheduleSummary }) =>
	summary.lastFive.length === 0 ? (
		copy.schedule.header.none
	) : (
		<Cluster gap="sm">
			{summary.lastFive.map((outcome, i) => (
				<OutcomeLetter key={i} outcome={outcome} />
			))}
		</Cluster>
	);

const kpis = (summary: ScheduleSummary): StatItem[] => {
	const rate = winRate(summary.record);
	const { remaining, streak } = summary;
	return [
		{
			label: copy.terms.record.label,
			value: recordText(summary.record),
			note:
				rate === undefined
					? copy.schedule.header.noGames
					: fill(copy.schedule.header.winRate, { rate: rateText(rate) }),
		},
		{
			label: copy.terms.pointDifferential.label,
			value: signed(summary.pointsFor - summary.pointsAgainst),
			note: fill(copy.schedule.header.pointsLine, {
				pf: summary.pointsFor,
				pa: summary.pointsAgainst,
			}),
		},
		{
			label: copy.schedule.header.lastFive,
			value: <LastFive summary={summary} />,
			note: streak
				? fill(copy.schedule.header.streak, {
						outcome: streak.outcome,
						length: streak.length,
					})
				: undefined,
		},
		{
			label: copy.schedule.header.remaining,
			value: remaining.total,
			note: fill(copy.schedule.header.homeAway, {
				home: remaining.home,
				away: remaining.away,
			}),
		},
	];
};

const phaseLine = (summary: ScheduleSummary, season: number, phase: Phase) => {
	if (phase < PHASE.REGULAR_SEASON) {
		return fill(copy.schedule.header.preseason, { season });
	}
	if (phase === PHASE.PLAYOFFS) {
		return fill(copy.schedule.header.playoffs, { season });
	}
	if (summary.currentWeek === undefined) {
		return fill(copy.schedule.header.season, { season });
	}
	return fill(copy.schedule.header.regularWeek, {
		season,
		week: summary.currentWeek,
		total: summary.totalWeeks,
	});
};

export const Header = ({
	summary,
	team,
	season,
	phase,
	actions,
	...timeline
}: {
	summary: ScheduleSummary;
	team: TeamInfo | undefined;
	season: number;
	phase: Phase;
	actions?: ReactNode;
	tid: number;
	teams: readonly TeamInfo[];
	selectedGid: number | undefined;
	nextGid: number | undefined;
	onSelect: (gid: number) => void;
}) => (
	<EntityHeader
		media={
			team ? (
				<TeamMark team={{ ...team, color: team.colors?.[0] }} size="xl" />
			) : undefined
		}
		context={phaseLine(summary, season, phase)}
		title={team ? `${team.region} ${team.name}` : copy.schedule.title}
		actions={actions}
		summary={
			<Stack gap="md">
				<StatGrid items={kpis(summary)} />
				{summary.rows.length > 0 ? (
					<Timeline rows={summary.rows} {...timeline} />
				) : null}
			</Stack>
		}
	/>
);
