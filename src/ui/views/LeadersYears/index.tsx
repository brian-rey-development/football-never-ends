import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { makeResponsiveDropdownOption } from "../../../common/makeResponsiveDropdownOption.tsx";
import { getCol } from "../../util/getCols.ts";
import { copy } from "../../copy.ts";
import {
	ButtonLink,
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	usePages,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	PODIUM,
	summaryItems,
	type SeasonLeaders,
	type YearsView,
} from "./model.ts";
import { LeaderTrend } from "./LeaderTrend.tsx";
import { LeaderCell, StatControls, statName } from "./shared.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

export const formatStatsDropdown = (stats: string[]) =>
	stats.map((stat) => {
		const col = getCol(`stat:${stat}`);
		return {
			key: stat,
			label: col.desc
				? makeResponsiveDropdownOption(col.title, col.desc)
				: col.title,
		};
	});

export const seasonColumn = <
	T extends { season: number; linkSeason: boolean },
>(): Column<T> => ({
	key: "season",
	label: copy.terms.season.label,
	align: "left",
	cell: (row) =>
		row.linkSeason ? (
			<a href={helpers.leagueUrl(["history", row.season])}>{row.season}</a>
		) : (
			row.season
		),
});

const placeColumn = (
	view: YearsView,
	place: number,
): Column<SeasonLeaders> => ({
	key: `place${place}`,
	label: helpers.ordinal(place + 1),
	align: "left",
	cell: (row) => (
		<LeaderCell p={row.leaders[place]} stat={view.stat} strong={place === 0} />
	),
});

const columns = (view: YearsView): Column<SeasonLeaders>[] => [
	seasonColumn<SeasonLeaders>(),
	...Array.from({ length: PODIUM }, (_, place) => placeColumn(view, place)),
];

const PAGE_SIZE = 25;

const SeasonsTable = ({ view }: { view: YearsView }) => {
	const rows = view.allLeaders.toSorted((a, b) => b.season - a.season);
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<>
			<Table
				columns={columns(view)}
				rows={shown}
				rowKey={(row) => row.season}
				isSubject={(row) => !!row.leaders[0]?.userTeam}
			/>
			{pager}
		</>
	);
};

// Who led the league in one stat, season by season, so eras can be compared at a glance
const LeadersYears = (view: YearsView) => {
	useTitleBar({
		title: copy.leadersYears.pageTitle,
		dropdown: {
			fields: [
				{
					key: "stat",
					options: formatStatsDropdown(view.stats),
					value: view.stat,
				},
				{
					key: "statType",
					options: dropdownOptions.statTypesStrict,
					value: view.statType,
				},
				{
					key: "playoffs",
					options: dropdownOptions.playoffsCombined,
					value: view.playoffs,
				},
			],
			view: "leadersYears",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={copy.leadersYears.context}
				title={statName(view.stat)}
				details={[copy.league.shared.qualified]}
				actions={
					<>
						<StatControls view={view} route="leaders_years" />
						<ButtonLink
							href={helpers.leagueUrl([
								"leaders_progressive",
								view.stat,
								view.statType,
								view.playoffs,
							])}
						>
							{copy.leadersYears.recordsOverTime}
						</ButtonLink>
					</>
				}
				summary={
					view.allLeaders.length > 0 ? (
						<StatGrid items={summaryItems(view)} size="sm" />
					) : undefined
				}
			/>
			<LeaderTrend view={view} />
			<Panel
				title={copy.leadersYears.panelTitle}
				flush={view.allLeaders.length > 0}
			>
				{view.allLeaders.length === 0 ? (
					<EmptyState>{EMPTY.gamesYet}</EmptyState>
				) : (
					<SeasonsTable view={view} />
				)}
			</Panel>
		</Page>
	);
};

export default LeadersYears;
