import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import {
	EmptyState,
	Meter,
	Panel,
	Table,
	Timeline,
	useColumnSort,
	type Column,
	type Span,
	Text,
} from "@fne/ui";
import type { View } from "@fne/contract";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { groupAwards } from "../../util/groupAwards.ts";
import { helpers } from "../../util/helpers.ts";

type PlayerView = View<"player">;
type Entry = PlayerView["events"][number];
type Injury = PlayerView["player"]["injuries"][number];

const MIN_INJURY_SCALE = 10;

const bySeason = (entries: Entry[]) =>
	[...Map.groupBy(entries, (entry) => entry.season)].map(([season, items]) => ({
		season,
		items,
	}));

const timelineItems = (entries: Entry[]) =>
	bySeason(entries)
		.toReversed()
		.map(({ season, items }) => ({
			key: String(season),
			when: season,
			content: items.map((item) => (
				<p key={item.eid}>
					<SafeHtml dirty={item.text} />
				</p>
			)),
		}));

export const TimelineBlock = ({
	title,
	entries,
	empty,
	span,
}: {
	title: string;
	entries: Entry[];
	empty: string;
	span: Span;
}) => (
	<Panel title={title} span={span}>
		{entries.length > 0 ? (
			<Timeline label={title} items={timelineItems(entries)} />
		) : (
			<EmptyState>{empty}</EmptyState>
		)}
	</Panel>
);

const seasonsText = (seasons: Record<string, readonly (number | string)[]>) =>
	Object.values(seasons).flat().join(", ");

export const AwardsBlock = ({
	awards,
	span,
}: {
	awards: PlayerView["player"]["awards"];
	span: Span;
}) => {
	const groups = groupAwards(awards);
	return (
		<Panel
			title={copy.player.history.awards}
			span={span}
			meta={
				groups.length > 0
					? fill(copy.player.history.awardsTotal, { count: awards.length })
					: undefined
			}
		>
			{groups.length > 0 ? (
				<Timeline
					label={copy.player.history.awards}
					items={groups.map((group) => ({
						key: group.type,
						when: `${group.count}×`,
						content: (
							<>
								<p>
									<b>{group.type}</b>
								</p>
								<Text tone="sub">{seasonsText(group.seasons)}</Text>
							</>
						),
					}))}
				/>
			) : (
				<EmptyState>{copy.player.history.noAwards}</EmptyState>
			)}
		</Panel>
	);
};

const injuryScale = (injuries: Injury[]) =>
	[0, Math.max(MIN_INJURY_SCALE, ...injuries.map((i) => i.games))] as const;

const hasDrops = (injuries: Injury[]) =>
	injuries.some((i) => i.ovrDrop !== undefined || i.potDrop !== undefined);

type InjuryRow = Injury & { order: number };

const SEVERITY_TEXT = (injury: Injury) =>
	helpers.upperCaseFirstLetter(injury.severity ?? "");

const dropColumns = (injuries: Injury[]): Column<InjuryRow>[] =>
	hasDrops(injuries)
		? [
				{
					key: "ovrDrop",
					label: copy.player.history.abilityLost,
					sortValue: (row) => row.ovrDrop,
					cell: (row) => row.ovrDrop ?? "",
				},
				{
					key: "potDrop",
					label: copy.player.history.potentialLost,
					sortValue: (row) => row.potDrop,
					cell: (row) => row.potDrop ?? "",
				},
			]
		: [];

const injuryColumns = (injuries: Injury[]): Column<InjuryRow>[] => {
	const scale = injuryScale(injuries);
	return [
		{
			key: "season",
			label: copy.terms.season.label,
			align: "left",
			sortValue: (row) => row.order,
			cell: (row) => row.season,
		},
		{
			key: "type",
			label: copy.players.shared.injury,
			align: "left",
			ascendingFirst: true,
			sortValue: (row) => row.type,
			cell: (row) => row.type,
		},
		{
			key: "games",
			label: copy.players.shared.gamesMissed,
			sortValue: (row) => row.games,
			cell: (row) => (
				<>
					<Meter value={row.games} domain={scale} tone="accent" />
					{row.games}
				</>
			),
		},
		{
			key: "severity",
			label: copy.player.history.severity,
			align: "left",
			sortValue: (row) => row.severity,
			cell: SEVERITY_TEXT,
		},
		...dropColumns(injuries),
	];
};

// Injuries arrive in the order they happened, which is finer than the season, so that order is what the season column sorts by
const InjuryTable = ({ injuries }: { injuries: Injury[] }) => {
	const columns = injuryColumns(injuries);
	const sorted = useColumnSort(
		injuries.map((injury, order) => ({ ...injury, order })),
		columns,
		{ key: "season", dir: "desc" },
	);
	return (
		<Table
			columns={columns}
			rows={sorted.rows}
			rowKey={(row) => row.order}
			sort={sorted.sort}
		/>
	);
};

export const InjuriesBlock = ({
	injuries,
	span,
}: {
	injuries: Injury[];
	span: Span;
}) => (
	<Panel
		title={copy.player.history.injuries}
		span={span}
		actions={
			injuries.length > 0
				? fill(copy.players.shared.gamesMissedCount, {
						games: countText(
							injuries.reduce((total, i) => total + i.games, 0),
							copy.players.shared.units.game,
						),
					})
				: undefined
		}
	>
		{injuries.length > 0 ? (
			<InjuryTable injuries={injuries} />
		) : (
			<EmptyState>{copy.players.shared.noInjuries}</EmptyState>
		)}
	</Panel>
);
