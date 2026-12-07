import { signed } from "@fne/kernel";
import type { ScheduleSummary } from "@fne/football";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { Cluster, Metric } from "@fne/ui";
import { rateText, recordText, winRate } from "./format.ts";
import { OutcomeLetter } from "./Outcome.tsx";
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

export const figures = (summary: ScheduleSummary) => {
	const rate = winRate(summary.record);
	const { remaining, streak } = summary;
	return [
		<Metric
			key="record"
			label={copy.terms.record.label}
			value={recordText(summary.record)}
			note={
				rate === undefined
					? copy.schedule.header.noGames
					: fill(copy.schedule.header.winRate, { rate: rateText(rate) })
			}
		/>,
		<Metric
			key="margin"
			label={copy.terms.pointDifferential.label}
			value={signed(summary.pointsFor - summary.pointsAgainst)}
			note={fill(copy.schedule.header.pointsLine, {
				pf: summary.pointsFor,
				pa: summary.pointsAgainst,
			})}
		/>,
		<Metric
			key="form"
			label={copy.schedule.header.lastFive}
			value={<LastFive summary={summary} />}
			note={
				streak
					? fill(copy.schedule.header.streak, {
							outcome: streak.outcome,
							length: streak.length,
						})
					: undefined
			}
		/>,
		<Metric
			key="remaining"
			label={copy.schedule.header.remaining}
			value={remaining.total}
			note={fill(copy.schedule.header.homeAway, {
				home: remaining.home,
				away: remaining.away,
			})}
		/>,
	];
};

export const phaseLine = (
	summary: ScheduleSummary,
	season: number,
	phase: Phase,
) => {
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
