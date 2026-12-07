import {
	EmptyState,
	ExplorerLayout,
	FilterBar,
	Panel,
	ScoreboardRow,
	SearchField,
	Select,
	Table,
	TextLink,
	usePages,
	useViewState,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { PHASE_TEXT } from "../../../common/constants.ts";
import { categories } from "../../../common/transactionInfo.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import {
	byKind,
	filterStories,
	groupStories,
	kindsIn,
	type Category,
	type Item,
	type KindFilter,
	type Level,
	type NewsView,
} from "./model.ts";
import { scoreGames } from "./scoreGames.ts";
import { CollegeDesk } from "./CollegeDesk.tsx";
import { wireColumns, type Ctx } from "./Story.tsx";

const W = copy.news.wire;
const F = W.filters;

const PAGE_SIZE = 30;

type Place = Pick<NewsView, "team" | "season" | "level" | "order">;

const goTo = (view: Place, patch: Partial<Place>) => {
	const next = { ...view, ...patch };
	navigateLeague([
		"news",
		teamSlug(next.team),
		next.season,
		next.level,
		next.order,
	]);
};

const LEVELS: { id: Level; label: string }[] = [
	{ id: "big", label: F.top },
	{ id: "normal", label: F.notable },
	{ id: "all", label: F.all },
	{ id: "college", label: F.college },
];

const levelOf = (raw: string): Level =>
	LEVELS.find((level) => level.id === raw)?.id ?? "big";

const CoverageSelect = ({ view }: { view: NewsView }) => (
	<Select
		aria-label={F.coverage}
		value={view.level}
		onChange={(e) => goTo(view, { level: levelOf(e.target.value) })}
	>
		{LEVELS.filter((level) => level.id !== "college" || view.collegeLeague).map(
			(level) => (
				<option key={level.id} value={level.id}>
					{level.label}
				</option>
			),
		)}
	</Select>
);

const OrderSelect = ({ view }: { view: NewsView }) => (
	<Select
		aria-label={F.order}
		value={view.order}
		onChange={(e) =>
			goTo(view, { order: e.target.value === "oldest" ? "oldest" : "newest" })
		}
	>
		<option value="newest">{F.newest}</option>
		<option value="oldest">{F.oldest}</option>
	</Select>
);

type KindProps = {
	kinds: Category[];
	kind: KindFilter;
	onKind: (kind: KindFilter) => void;
};

const KindSelect = ({ kinds, kind, onKind }: KindProps) => (
	<Select
		aria-label={W.desk.kind}
		value={kind === "all" || kinds.includes(kind) ? kind : "all"}
		onChange={(e) => onKind(kinds.find((k) => k === e.target.value) ?? "all")}
	>
		<option value="all">{W.desk.allKinds}</option>
		{kinds.map((k) => (
			<option key={k} value={k}>
				{categories[k].text}
			</option>
		))}
	</Select>
);

type FilterProps = KindProps & {
	view: NewsView;
	query: string;
	onQuery: (query: string) => void;
};

const Filters = ({ view, query, onQuery, ...kind }: FilterProps) => (
	<FilterBar
		search={
			<SearchField
				value={query}
				onChange={onQuery}
				label={W.search.label}
				placeholder={W.search.placeholder}
			/>
		}
	>
		{view.level === "college" ? null : (
			<TeamSelect
				value={view.team}
				onChange={(team) => goTo(view, { team })}
				extra={[
					{ value: "all", label: F.allTeams },
					{ value: "watch", label: F.watchlist },
				]}
			/>
		)}
		<SeasonSelect
			value={view.season}
			format={(season) => fill(W.seasonOption, { season })}
			onChange={(season) => goTo(view, { season })}
		/>
		<CoverageSelect view={view} />
		{view.level === "college" ? null : (
			<>
				<KindSelect {...kind} />
				<OrderSelect view={view} />
			</>
		)}
	</FilterBar>
);

const Feed = ({
	items,
	ctx,
	resetKey,
}: {
	items: Item[];
	ctx: Ctx;
	resetKey: string;
}) => {
	const { shown, pager } = usePages(items, PAGE_SIZE, resetKey, "wire");
	return (
		<Panel
			title={W.desk.title}
			sub={fill(W.desk.count, { count: items.length })}
			flush={items.length > 0}
		>
			{items.length === 0 ? (
				<EmptyState>{W.empty}</EmptyState>
			) : (
				<Table
					columns={wireColumns(ctx)}
					rows={shown}
					rowKey={(item) => item.key}
				/>
			)}
			{pager}
		</Panel>
	);
};

// The phase the wire is reporting from, only for the season being played
const usePhase = (view: NewsView) => {
	const { phase, season } = useLocal(["phase", "season"]);
	return view.season === season
		? helpers.upperCaseFirstLetter(PHASE_TEXT[phase])
		: undefined;
};

const Scores = ({ view }: { view: NewsView }) => (
	<ScoreboardRow
		title={W.scores.title}
		link={
			<TextLink href={helpers.leagueUrl(["schedule"])}>
				{W.scores.schedule}
			</TextLink>
		}
		games={scoreGames(view)}
	/>
);

const News = (view: NewsView) => {
	const phase = usePhase(view);
	const [query, setQuery] = useViewState("query", "");
	const [kind, setKind] = useViewState<KindFilter>("kind", "all");
	const matching = groupStories(filterStories(view, query.trim()));
	const college = view.level === "college";
	const showScores =
		!college && query === "" && kind === "all" && view.results.length > 0;
	return (
		<ExplorerLayout
			header={{
				title: W.title,
				facts: phase ? [{ label: W.phase, value: phase }] : undefined,
			}}
			filters={
				<Filters
					view={view}
					query={query}
					onQuery={setQuery}
					kinds={kindsIn(matching)}
					kind={kind}
					onKind={setKind}
				/>
			}
		>
			{showScores ? <Scores view={view} /> : null}
			{college ? (
				<CollegeDesk wire={view.college} query={query.trim()} />
			) : (
				<Feed
					items={byKind(matching, kind)}
					ctx={{ teams: view.teams, events: view.events }}
					resetKey={`${query}|${kind}`}
				/>
			)}
		</ExplorerLayout>
	);
};

export default News;
