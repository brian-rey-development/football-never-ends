import { copy, fill } from "../copy.ts";
import { whereHePlays } from "../../common/whereHePlays.ts";
import { seasonPhaseFacts } from "../util/seasonPhaseFacts.ts";
import type { View } from "@fne/contract";
import {
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	Key,
	KeyItem,
	Page,
	Panel,
	StatGrid,
	RangeCell,
	ScaleHead,
	usePages,
	type Column,
	type StatItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import {
	ReportButton,
	UNKNOWN_POT_TITLE,
	changeNote,
	reportWhen,
} from "../components/ScoutingReport.tsx";
import { rangeOf } from "../util/gradeText.ts";
import { teamAccentVars } from "@fne/ui";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { RangeTrack } from "../components/domain/RangeTrack.tsx";

const PAGE_SIZE = 25;

type Props = View<"scoutingReports">;
type Pending = Props["pending"][number];
type Report = Props["reports"][number];
type Range = Report["after"]["ovrRange"];
type Latest = { report: Report; count: number };

// Reported players are mostly starters, so the bars zoom to the upper half of the scale where ranges differ
const REPORT_DOMAIN = [40, 100] as const;

const REPORT_TICKS = [40, 60, 80, 100];

const PRIOR_RANGE = "var(--mark-grey)";

const PENDING_STATE = {
	enabled: true,
	ownPlayer: false,
	pending: true,
	canRequest: false,
};

const ScaleLabel = ({ label }: { label: string }) => (
	<ScaleHead label={label} values={REPORT_TICKS} domain={REPORT_DOMAIN} />
);

const useAbbrevOf = () => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (tid: number) =>
		whereHePlays(tid, (team) => teamInfoCache[team]?.abbrev);
};

const PlayerCell = ({ p, sub }: { p: Pending | Report; sub: string }) => (
	<>
		<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
		<Text tone="sub">{sub}</Text>
	</>
);

const playerSub = (p: Pending | Report, team: string) =>
	fill(copy.scoutingReports.playerLine, { pos: p.pos, age: p.age, team });

// Reports arrive newest first, so the first one seen for a player is the current read and the rest are history
const latestPerPlayer = (reports: Report[]): Latest[] => {
	const byPid = new Map<number, Latest>();
	for (const report of reports) {
		const seen = byPid.get(report.pid);
		byPid.set(report.pid, {
			report: seen?.report ?? report,
			count: (seen?.count ?? 0) + 1,
		});
	}
	return [...byPid.values()];
};

const summaryItems = ({ capacity, pending, reports }: Props): StatItem[] => [
	{
		label: copy.scoutingReports.capacityLabel,
		value: fill(copy.scoutingReports.capacityValue, {
			remaining: capacity.remaining,
			perWeek: capacity.perWeek,
		}),
		note: fill(copy.scoutingReports.capacityNote, { used: capacity.used }),
	},
	{
		label: copy.scoutingReports.pending,
		value: pending.length,
		note: copy.scoutingReports.pendingNote,
	},
	{
		label: copy.scoutingReports.playersScouted,
		value: latestPerPlayer(reports).length,
	},
	{ label: copy.scoutingReports.delivered, value: reports.length },
];

const pendingColumns = (
	abbrevOf: (tid: number) => string,
): Column<Pending>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (p) => <PlayerCell p={p} sub={playerSub(p, abbrevOf(p.tid))} />,
	},
	{
		key: "ovr",
		label: <ScaleLabel label={copy.terms.abilityRange.label} />,
		align: "left",
		cell: (p) =>
			p.ovrRange ? (
				<RangeCell>
					<RangeTrack range={p.ovrRange} domain={REPORT_DOMAIN} />
					{rangeOf(p.ovrRange)}
				</RangeCell>
			) : (
				rangeOf(p.ovrRange)
			),
	},
	{
		key: "requested",
		label: copy.scoutingReports.requested,
		cell: (p) => reportWhen(p.season, p.phase),
	},
	{
		key: "cancel",
		label: <VisuallyHidden>{copy.buttons.cancel}</VisuallyHidden>,
		align: "right",
		cell: (p) => (
			<ReportButton
				state={PENDING_STATE}
				pid={p.pid}
				variant="secondary"
				short
			/>
		),
	},
];

const NarrowingCell = ({
	before,
	after,
}: {
	before: Range | undefined;
	after: Range | undefined;
}) =>
	after ? (
		<>
			<RangeCell>
				<RangeTrack range={after} behind={before} domain={REPORT_DOMAIN} />
				{rangeOf(after)}
			</RangeCell>
			<Text tone="sub">{changeNote(before, after)}</Text>
		</>
	) : (
		<span title={UNKNOWN_POT_TITLE}>{copy.scoutingReports.stillUnknown}</span>
	);

const deliveredColumns = (
	abbrevOf: (tid: number) => string,
): Column<Latest>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: ({ report }) => (
			<PlayerCell p={report} sub={playerSub(report, abbrevOf(report.tid))} />
		),
	},
	{
		key: "ovr",
		label: <ScaleLabel label={copy.terms.ability.label} />,
		align: "left",
		cell: ({ report }) => (
			<NarrowingCell
				before={report.before.ovrRange}
				after={report.after.ovrRange}
			/>
		),
	},
	{
		key: "pot",
		label: <ScaleLabel label={copy.terms.potential.label} />,
		align: "left",
		cell: ({ report }) => (
			<NarrowingCell
				before={report.before.potRange}
				after={report.after.potRange}
			/>
		),
	},
	{
		key: "count",
		label: copy.scoutingReports.reports,
		cell: ({ count }) => count,
	},
	{
		key: "delivered",
		label: copy.scoutingReports.latest,
		cell: ({ report }) =>
			reportWhen(report.deliveredSeason, report.deliveredPhase),
	},
];

const RangesKey = () => (
	<Key>
		<KeyItem kind="band" color={PRIOR_RANGE}>
			{copy.scoutingReports.priorRange}
		</KeyItem>
		<KeyItem kind="band">{copy.scoutingReports.currentRange}</KeyItem>
	</Key>
);

const PendingPanel = ({ pending }: { pending: Pending[] }) => {
	const abbrevOf = useAbbrevOf();
	const { shown, pager } = usePages(pending, PAGE_SIZE);
	return (
		<Panel
			title={copy.scoutingReports.pendingReports}
			meta={pending.length}
			flush
		>
			<Table
				columns={pendingColumns(abbrevOf)}
				rows={shown}
				rowKey={(p) => p.pid}
				empty={copy.scoutingReports.noPending}
			/>
			{pager}
		</Panel>
	);
};

const DeliveredPanel = ({ reports }: { reports: Report[] }) => {
	const abbrevOf = useAbbrevOf();
	const { shown, pager } = usePages(latestPerPlayer(reports), PAGE_SIZE);
	return (
		<Panel
			title={copy.scoutingReports.deliveredReports}
			actions={<RangesKey />}
			flush
		>
			<Table
				columns={deliveredColumns(abbrevOf)}
				rows={shown}
				rowKey={({ report }) => report.pid}
				empty={copy.scoutingReports.noDelivered}
			/>
			{pager}
		</Panel>
	);
};

// The scouting department's desk: how much capacity is left this week, what is on order, and how far each report narrowed a player's ranges
const ScoutingReports = (props: Props) => {
	if (!props.enabled) {
		return (
			<Page>
				<EmptyState>{copy.scoutingReports.disabled}</EmptyState>
			</Page>
		);
	}
	return (
		<Page accent={teamAccentVars(props.colors)}>
			<EntityHeader
				title={copy.scoutingReports.pageTitle}
				facts={seasonPhaseFacts(props.season, props.phase)}
				summary={<StatGrid items={summaryItems(props)} size="sm" />}
			/>
			<Grid>
				<PendingPanel pending={props.pending} />
				<DeliveredPanel reports={props.reports} />
			</Grid>
		</Page>
	);
};

export default ScoutingReports;
