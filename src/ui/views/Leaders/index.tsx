import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { copy } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useState } from "react";
import {
	BarList,
	EmptyState,
	EntityHeader,
	Grid,
	Meter,
	Page,
	Panel,
	Segmented,
	Tabs,
	Tip,
	TextLink,
	type BarRow,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import {
	GROUPS,
	categoriesIn,
	categoryTitle,
	firstGroupWithLeaders,
	leaderName,
	leaderNote,
	statusMarks,
	scopeText,
	type Category,
	type GroupId,
	type LeadersView,
	type Scope,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

type SeasonType = LeadersView["playoffs"];

const SEASON_TYPES: { id: SeasonType; label: string }[] = [
	{ id: "regularSeason", label: copy.terms.regularSeason.label },
	{ id: "playoffs", label: copy.terms.playoffs.label },
	{ id: "combined", label: copy.leaders.combined },
];

const SCOPES: { value: "career" | "all"; label: string }[] = [
	{ value: "career", label: copy.terms.career.label },
	{ value: "all", label: copy.terms.allSeasons.label },
];

const goTo = (view: LeadersView, season: Scope, playoffs: SeasonType) =>
	navigateLeague(["leaders", season, view.statType, playoffs]);

const leaderRows = (cat: Category, view: LeadersView): BarRow[] => {
	const top = Math.max(...cat.leaders.map((l) => l.stat), 0);
	const marks = statusMarks(cat.leaders, view.highlightActiveAndHOF);
	return cat.leaders.map((leader, i) => ({
		key: String(leader.key),
		rank: i + 1,
		label: (
			<a href={helpers.leagueUrl(["player", leader.pid])}>
				{leaderName(leader)}
			</a>
		),
		note: leaderNote(leader, marks),
		bar: <Meter value={leader.stat} domain={[0, top || 1]} />,
		value: helpers.roundStat(leader.stat, cat.stat, false),
		subject: leader.userTeam,
	}));
};

const CategoryPanel = ({ cat, view }: { cat: Category; view: LeadersView }) => {
	const { title, abbrev, description } = categoryTitle(cat);
	return (
		<Panel
			title={title}
			span={4}
			meta={description ? <Tip tip={description}>{abbrev}</Tip> : abbrev}
			actions={
				<TextLink href={helpers.leagueUrl(["leaders_years", cat.stat])}>
					{copy.leaders.bySeason}
				</TextLink>
			}
		>
			{cat.leaders.length > 0 ? (
				<BarList label={title} noteBelow rows={leaderRows(cat, view)} />
			) : (
				<EmptyState>{copy.leaders.noQualified}</EmptyState>
			)}
		</Panel>
	);
};

const Controls = ({ view }: { view: LeadersView }) => (
	<>
		<Segmented
			label={copy.terms.games.label}
			items={SEASON_TYPES}
			value={view.playoffs}
			onChange={(playoffs) => goTo(view, view.season, playoffs)}
		/>
		<SeasonSelect
			value={view.season}
			extra={SCOPES}
			onChange={(season) => goTo(view, season, view.playoffs)}
		/>
	</>
);

// Leaders are grouped by the job they measure, so a GM reads one unit at a time instead of 23 tables at once
const Leaders = (view: LeadersView) => {
	useTitleBar({
		title: copy.leaders.title,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{
					key: "season",
					options: { type: "seasons", career: true, all: true },
					value: view.season,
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
			view: "leaders",
		},
	});
	const [group, setGroup] = useState<GroupId>(() =>
		firstGroupWithLeaders(view.categories),
	);
	const empty = view.categories.every((cat) => cat.leaders.length === 0);
	return (
		<Page>
			<EntityHeader
				context={scopeText(view.season)}
				title={copy.leaders.title}
				details={[copy.league.shared.qualified]}
				actions={<Controls view={view} />}
				tabs={
					<Tabs
						label={copy.leaders.statGroup}
						items={GROUPS}
						value={group}
						onChange={setGroup}
					/>
				}
			/>
			{empty ? (
				<Panel title={copy.leaders.panelTitle}>
					<EmptyState>{EMPTY.gamesYet}</EmptyState>
				</Panel>
			) : (
				<Grid>
					{categoriesIn(view.categories, group).map((cat) => (
						<CategoryPanel key={cat.stat} cat={cat} view={view} />
					))}
				</Grid>
			)}
		</Page>
	);
};

export default Leaders;
