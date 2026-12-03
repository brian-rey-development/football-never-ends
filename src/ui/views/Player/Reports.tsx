import { copy, fill } from "../../copy.ts";
import clsx from "clsx";
import { countText } from "../../../common/countText.ts";
import { PHASE } from "../../../common/constants.ts";
import { getDaysPerWeek } from "../../../common/scoutingReports.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { View } from "@fne/contract";
import {
	ReportButton,
	changeNote,
	reportWhen,
} from "../../components/ScoutingReport.tsx";
import { rangeOf } from "../../util/gradeText.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	Cluster,
	KeyValues,
	Panel,
	SectionHeading,
	Stack,
	StatGrid,
	TextLink,
	type StatItem,
	Text,
} from "@fne/ui";

export type ScoutingSummary = View<"player">["scoutingReport"];

type Latest = NonNullable<ScoutingSummary["latest"]>;

const statusText = (summary: ScoutingSummary) => {
	if (summary.ownPlayer) {
		return copy.player.reports.onRoster;
	}
	if (summary.pending) {
		return copy.player.reports.pending;
	}
	return summary.reports > 0
		? copy.player.reports.scouted
		: copy.player.reports.notScouted;
};

type RangeLabels = { ovr: string; pot: string };

const REPORT_LABELS: RangeLabels = {
	ovr: copy.terms.abilityRange.label,
	pot: copy.players.shared.potentialRange,
};

const rangeTiles = (
	{ before, after }: Latest,
	labels: RangeLabels = REPORT_LABELS,
): StatItem[] => [
	{
		label: labels.ovr,
		value: rangeOf(after.ovrRange),
		note: changeNote(before.ovrRange, after.ovrRange),
	},
	{
		label: labels.pot,
		value: rangeOf(after.potRange),
		note: after.potRange
			? changeNote(before.potRange, after.potRange)
			: undefined,
	},
];

const statusTiles = (summary: ScoutingSummary): StatItem[] => [
	{
		label: copy.terms.status.label,
		value: statusText(summary),
		note: fill(copy.player.reports.onFile, {
			reports: countText(summary.reports, copy.players.shared.units.report),
		}),
	},
	{
		label: copy.player.reports.leftThisWeek,
		value: fill(copy.player.reports.leftOf, {
			remaining: summary.capacity.remaining,
			perWeek: summary.capacity.perWeek,
		}),
		note: copy.player.reports.leftNote,
	},
];

const LatestText = ({ latest }: { latest: Latest }) => (
	<>
		<SectionHeading>
			{fill(copy.player.reports.latest, {
				when: reportWhen(latest.deliveredSeason, latest.deliveredPhase),
			})}
		</SectionHeading>
		<p>{latest.text}</p>
	</>
);

// With a pid the request sits here, beside the reports it adds to
export const ReportsBlock = ({
	summary,
	pid,
}: {
	summary: ScoutingSummary;
	pid?: number;
}) => (
	<Panel
		title={copy.player.reports.title}
		actions={
			<Cluster>
				<a href={helpers.leagueUrl(["scouting_reports"])}>
					{copy.player.reports.allReports}
				</a>
				{pid === undefined ? null : (
					<ReportButton state={summary} pid={pid} className="ds-btn" />
				)}
			</Cluster>
		}
	>
		<StatGrid
			size="sm"
			columns={2}
			items={[
				...statusTiles(summary),
				...(summary.latest ? rangeTiles(summary.latest) : []),
			]}
		/>
		{summary.latest ? <LatestText latest={summary.latest} /> : null}
		<Text tone="sub" as="p">
			{copy.player.reports.howReportsWork}
		</Text>
	</Panel>
);

const R = copy.player.reports;

const DEPARTMENT_LABELS: RangeLabels = {
	ovr: copy.player.scouting.estimatedAbility,
	pot: copy.player.scouting.estimatedPotential,
};

type DeliveryKey = "deliveryGame" | "deliveryDay" | "deliveryPhase";

// Reports are written after every simulated day, which is a game in the season and a day of free agency, and in the other phases when the phase ends
const deliveryKey = (phase: Phase): DeliveryKey => {
	if (phase === PHASE.FREE_AGENCY) {
		return "deliveryDay";
	}
	return getDaysPerWeek(phase) === undefined ? "deliveryPhase" : "deliveryGame";
};

const CapacityMeter = ({
	capacity,
}: {
	capacity: ScoutingSummary["capacity"];
}) => {
	const caption = fill(R.capacityStrip, capacity);
	return (
		<div className="sw-capacity">
			<div className="sw-capacity-head">
				<span>{R.leftThisWeek}</span>
				<b>{fill(R.capacityValue, capacity)}</b>
			</div>
			<ul className="ds-progress-strip" role="img" aria-label={caption}>
				{Array.from({ length: capacity.perWeek }, (_, i) => (
					<li
						key={i}
						className={i < capacity.remaining ? "ds-progress-done" : undefined}
					/>
				))}
			</ul>
		</div>
	);
};

const RequestAction = ({
	summary,
	pid,
}: {
	summary: ScoutingSummary;
	pid: number;
}) => {
	const hidden = !summary.enabled || summary.ownPlayer;
	const blocked = !summary.pending && !summary.canRequest;
	return (
		<Stack gap="xs">
			<ReportButton
				state={summary}
				pid={pid}
				className={clsx(
					"ds-btn sw-request",
					summary.pending ? "ds-btn-secondary" : "ds-btn-primary",
				)}
			/>
			{(hidden || blocked) && summary.blockedReason ? (
				<Text tone="sub" as="p">
					{summary.blockedReason}
				</Text>
			) : null}
		</Stack>
	);
};

const departmentItems = (
	summary: ScoutingSummary,
	delivery: string,
): StatItem[] => [
	{
		label: R.onFileLabel,
		value: countText(summary.reports, copy.players.shared.units.report),
		note: summary.latest
			? fill(copy.player.scouting.lastReport, {
					when: reportWhen(
						summary.latest.deliveredSeason,
						summary.latest.deliveredPhase,
					),
				})
			: undefined,
	},
	{
		label: R.delivery,
		value: delivery,
		note: summary.pending ? R.requested : undefined,
	},
];

const LatestFacts = ({ latest }: { latest: Latest }) => (
	<Stack gap="sm">
		<SectionHeading>
			{fill(R.latest, {
				when: reportWhen(latest.deliveredSeason, latest.deliveredPhase),
			})}
		</SectionHeading>
		<StatGrid
			size="sm"
			columns={2}
			items={rangeTiles(latest, DEPARTMENT_LABELS)}
		/>
	</Stack>
);

// The weekly capacity, what a report costs and when it arrives, with the request as the one primary action of the tab
export const ScoutingDepartment = ({
	summary,
	pid,
}: {
	summary: ScoutingSummary;
	pid: number;
}) => {
	const { phase } = useLocal(["phase"]);
	return (
		<Panel
			title={R.department}
			actions={
				<TextLink href={helpers.leagueUrl(["scouting_reports"])}>
					{R.allReports}
				</TextLink>
			}
		>
			<Stack gap="md">
				<CapacityMeter capacity={summary.capacity} />
				<KeyValues items={departmentItems(summary, R[deliveryKey(phase)])} />
				<RequestAction summary={summary} pid={pid} />
				{summary.latest ? <LatestFacts latest={summary.latest} /> : null}
				<Text tone="sub" as="p">
					{R.howReportsWork}
				</Text>
			</Stack>
		</Panel>
	);
};
