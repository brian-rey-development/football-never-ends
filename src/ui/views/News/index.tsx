import { useState } from "react";
import {
	EmptyState,
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	Panel,
	ScoreboardRow,
	SearchField,
	Select,
	Table,
	Tabs,
	TextLink,
	usePages,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { teamSlug } from "../../components/TeamSelect.tsx";
import { PHASE_TEXT } from "../../../common/constants.ts";
import { categories } from "../../../common/transactionInfo.ts";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import {
	SECTIONS,
	byKind,
	filterStories,
	frontPage,
	groupStories,
	kindsIn,
	type Category,
	type Item,
	type KindFilter,
	type Level,
	type NewsView,
	type Section,
} from "./model.ts";
import { scoreGames } from "./scoreGames.ts";
import { CollegeDesk } from "./CollegeDesk.tsx";
import { StoryList, wireColumns, type Ctx } from "./Story.tsx";

const W = copy.news.wire;

const PAGE_SIZE = 30;

const ROUTES: Record<Section, { team: "all" | "user"; level: Level }> = {
	top: { team: "all", level: "big" },
	team: { team: "user", level: "all" },
	league: { team: "all", level: "all" },
	transactions: { team: "all", level: "all" },
	college: { team: "all", level: "college" },
};

const sectionOf = (view: NewsView, userTid: number): Section => {
	if (view.level === "college") {
		return "college";
	}
	return view.team === userTid
		? "team"
		: view.level === "big"
			? "top"
			: "league";
};

const goTo = (section: Section, season: number, userTid: number) => {
	const { team, level } = ROUTES[section];
	const slug = teamSlug(team === "user" ? userTid : "all");
	navigateLeague(["news", slug, season, level, "newest"]);
};

const capitalize = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

// The phase the wire is reporting from, only for the season being played
const usePhase = (view: NewsView) => {
	const { phase, season } = useLocal(["phase", "season"]);
	return view.season === season
		? capitalize(PHASE_TEXT[String(phase) as keyof typeof PHASE_TEXT])
		: undefined;
};

type MastProps = {
	view: NewsView;
	section: Section;
	onSection: (section: Section) => void;
	query: string;
	onQuery: (query: string) => void;
	teamName: string;
	phase: string | undefined;
};

const Masthead = ({
	view,
	section,
	onSection,
	query,
	onQuery,
	teamName,
	phase,
}: MastProps) => (
	<EntityHeader
		title={W.title}
		facts={phase ? [{ label: W.phase, value: phase }] : undefined}
		actions={
			<>
				<SeasonSelect
					value={view.season}
					format={(season) => fill(W.seasonOption, { season })}
					onChange={(season) =>
						navigateLeague([
							"news",
							teamSlug(view.team),
							season,
							view.level,
							"newest",
						])
					}
				/>
				<SearchField
					value={query}
					onChange={onQuery}
					label={W.search.label}
					placeholder={W.search.placeholder}
				/>
			</>
		}
		tabs={
			<Tabs
				label={W.sectionsLabel}
				items={SECTIONS.filter(
					(id) => id !== "college" || view.collegeLeague,
				).map((id) => ({
					id,
					label: fill(W.sections[id], { team: teamName }),
				}))}
				value={section}
				onChange={onSection}
			/>
		}
	/>
);

const Front = ({ items, ctx }: { items: Item[]; ctx: Ctx }) => {
	const { lead, second, headlines } = frontPage(items);
	if (!lead) {
		return null;
	}
	return (
		<>
			<GridColumn span={headlines.length > 0 ? 8 : 12}>
				<Panel title={W.front.title}>
					<StoryList items={second ? [lead, second] : [lead]} ctx={ctx} lead />
				</Panel>
			</GridColumn>
			{headlines.length > 0 ? (
				<GridColumn span={4}>
					<Panel title={W.front.headlines}>
						<StoryList items={headlines} ctx={ctx} />
					</Panel>
				</GridColumn>
			) : null}
		</>
	);
};

const KindSelect = ({
	kinds,
	value,
	onChange,
}: {
	kinds: Category[];
	value: KindFilter;
	onChange: (kind: KindFilter) => void;
}) => (
	<Select
		aria-label={W.desk.filter}
		value={value}
		onChange={(e) => onChange(e.target.value as KindFilter)}
	>
		<option value="all">{W.desk.all}</option>
		{kinds.map((kind) => (
			<option key={kind} value={kind}>
				{categories[kind].text}
			</option>
		))}
	</Select>
);

// The news desk: everything off the front page, newest first, one row a story
const Desk = ({ items, ctx }: { items: Item[]; ctx: Ctx }) => {
	const [kind, setKind] = useState<KindFilter>("all");
	const { shown, pager } = usePages(byKind(items, kind), PAGE_SIZE);
	return items.length === 0 ? null : (
		<Panel
			span={12}
			flush
			title={W.desk.title}
			actions={
				<KindSelect kinds={kindsIn(items)} value={kind} onChange={setKind} />
			}
		>
			<Table
				columns={wireColumns(ctx)}
				rows={shown}
				rowKey={(item) => item.key}
			/>
			{pager}
		</Panel>
	);
};

const Stories = ({
	view,
	section,
	query,
}: {
	view: NewsView;
	section: Section;
	query: string;
}) => {
	const items = groupStories(filterStories(view, section, query));
	const ctx = { teams: view.teams, events: view.events };
	if (items.length === 0) {
		return (
			<Panel span={12}>
				<EmptyState>{W.empty}</EmptyState>
			</Panel>
		);
	}
	const withFront = section !== "transactions" && query === "";
	const rest = withFront ? frontPage(items).rest : items;
	return (
		<>
			{withFront ? <Front items={items} ctx={ctx} /> : null}
			<Desk key={`${section}:${query}`} items={rest} ctx={ctx} />
		</>
	);
};

// The league's news as a sports publication: the latest scores, the front page, then the wire of everything else
const News = (view: NewsView) => {
	const { userTid } = useLocal(["userTid"]);
	const phase = usePhase(view);
	const [section, setSection] = useState(() => sectionOf(view, userTid));
	const [query, setQuery] = useState("");
	const showScores =
		section !== "transactions" &&
		section !== "college" &&
		query === "" &&
		view.results.length > 0;

	return (
		<Page>
			<Masthead
				view={view}
				section={section}
				onSection={(next) => {
					setSection(next);
					goTo(next, view.season, userTid);
				}}
				query={query}
				onQuery={setQuery}
				teamName={view.teams[userTid]?.name ?? ""}
				phase={phase}
			/>
			{showScores ? (
				<ScoreboardRow
					title={copy.news.wire.scores.title}
					link={
						<TextLink href={helpers.leagueUrl(["schedule"])}>
							{copy.news.wire.scores.schedule}
						</TextLink>
					}
					games={scoreGames(view)}
				/>
			) : null}
			{section === "college" ? (
				<Grid>
					<CollegeDesk wire={view.college} query={query.trim()} />
				</Grid>
			) : (
				<Grid>
					<Stories view={view} section={section} query={query.trim()} />
				</Grid>
			)}
		</Page>
	);
};

export default News;
