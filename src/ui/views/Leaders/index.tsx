import { copy, fill } from "../../copy.ts";
import { getCols } from "../../util/getCols.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	Select,
	Tabs,
	TextLink,
	Text,
	useViewState,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { GamesFilter } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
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
	type Leader,
	type LeadersView,
	type Scope,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

type SeasonType = LeadersView["playoffs"];

const SCOPES: { value: "career" | "all"; label: string }[] = [
	{ value: "career", label: copy.terms.career.label },
	{ value: "all", label: copy.terms.allSeasons.label },
];

const goTo = (view: LeadersView, season: Scope, playoffs: SeasonType) =>
	navigateLeague(["leaders", season, view.statType, playoffs]);

const columns = (
	cat: Category,
	marks: ReturnType<typeof statusMarks>,
): Column<Leader>[] => {
	const col = getCols([`stat:${cat.stat}`])[0]!;
	const seasonal = cat.leaders.some((leader) => leader.season !== undefined);
	return [
		{
			key: "player",
			label: copy.terms.player.label,
			align: "left",
			fill: true,
			ascendingFirst: true,
			sortValue: (leader) => leader.lastName,
			cell: (leader) => (
				<>
					<a href={helpers.leagueUrl(["player", leader.pid])}>
						{leaderName(leader)}
					</a>
					<Text tone="sub">{leaderNote(leader, marks)}</Text>
				</>
			),
		},
		...(seasonal
			? [
					{
						key: "season",
						label: copy.terms.season.label,
						sortValue: (leader: Leader) => leader.season,
						cell: (leader: Leader) => leader.season,
					},
				]
			: []),
		{
			key: "stat",
			label: col.title,
			tip: col.desc,
			sortValue: (leader) => leader.stat,
			cell: (leader) => helpers.roundStat(leader.stat, cat.stat, false),
		},
	];
};

type BoardProps = {
	view: LeadersView;
	cat: Category;
	cats: Category[];
	group: GroupId;
	setGroup: (group: GroupId) => void;
	setStat: (stat: string) => void;
};

const Board = ({ view, cat, cats, group, setGroup, setStat }: BoardProps) => {
	const { title, description } = categoryTitle(cat);
	const marks = statusMarks(cat.leaders, view.highlightActiveAndHOF);
	const empty = view.categories.every((c) => c.leaders.length === 0);
	const table = useLeagueTable<Leader>({
		name: `leaders-${cat.stat}`,
		columns: columns(cat, marks),
		rows: [...cat.leaders],
		rowKey: (leader) => String(leader.key),
		isSubject: (leader) => leader.userTeam,
		initialSort: { key: "stat", dir: "desc" },
		rank: true,
		empty: empty ? EMPTY.gamesYet : copy.leaders.noQualified,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.leaders.title,
				context: scopeText(view.season),
				meta: copy.league.shared.qualified,
				actions: (
					<SeasonSelect
						value={view.season}
						extra={SCOPES}
						onChange={(season) => goTo(view, season, view.playoffs)}
					/>
				),
				tabs: (
					<Tabs
						label={copy.leaders.statGroup}
						items={GROUPS}
						value={group}
						onChange={setGroup}
					/>
				),
			}}
			filters={
				<FilterBar>
					<Select
						aria-label={copy.leaders.stat}
						value={cat.stat}
						onChange={(e) => setStat(e.target.value)}
					>
						{cats.map((c) => (
							<option key={c.stat} value={c.stat}>
								{categoryTitle(c).title}
							</option>
						))}
					</Select>
					<GamesFilter
						value={view.playoffs}
						kinds={["regularSeason", "playoffs", "combined"]}
						onChange={(playoffs) => goTo(view, view.season, playoffs)}
					/>
				</FilterBar>
			}
		>
			<Panel
				title={title}
				tip={description}
				sub={fill(copy.leaders.count, { count: cat.leaders.length })}
				actions={
					<TextLink href={helpers.leagueUrl(["leaders_years", cat.stat])}>
						{copy.leaders.bySeason}
					</TextLink>
				}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

// Leaders are grouped by the job they measure, so a GM reads the ten best at one stat at a time and compares them in a ranked table
const Leaders = (view: LeadersView) => {
	const [group, setGroup] = useViewState<GroupId>(
		"group",
		firstGroupWithLeaders(view.categories),
	);
	const [stat, setStat] = useViewState("stat", "");
	const cats = categoriesIn(view.categories, group);
	const cat = cats.find((c) => c.stat === stat) ?? cats[0];
	if (!cat) {
		return null;
	}
	return (
		<Board
			key={cat.stat}
			view={view}
			cat={cat}
			cats={cats}
			group={group}
			setGroup={setGroup}
			setStat={setStat}
		/>
	);
};

export default Leaders;
