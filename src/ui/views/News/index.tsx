import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { useEffect, useRef, useState } from "react";
import { BrandBadge } from "../../components/Brand.tsx";
import {
	Button,
	EmptyState,
	Icon,
	Page,
	Panel,
	ScoreboardRow,
	SearchField,
	Select,
	Surface,
	Tabs,
	TextLink,
	usePages,
	VisuallyHidden,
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
import {
	HeadlineItem,
	LeadStory,
	SecondStory,
	WireRow,
	type Ctx,
} from "./Story.tsx";

const W = copy.news.wire;

const PAGE_SIZE = 30;

const DESK_ID = "news-desk";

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

// Search sits behind an icon so the masthead stays one line, and opens focused
const SearchToggle = ({
	query,
	onQuery,
}: {
	query: string;
	onQuery: (query: string) => void;
}) => {
	const [open, setOpen] = useState(query !== "");
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (open) {
			box.current?.querySelector("input")?.focus();
		}
	}, [open]);
	if (!open) {
		return (
			<Button
				variant="quiet"
				aria-label={W.search.open}
				onClick={() => setOpen(true)}
			>
				<Icon name="search" />
			</Button>
		);
	}
	return (
		<div ref={box} className="news-search" onBlur={() => setOpen(query !== "")}>
			<SearchField
				value={query}
				onChange={onQuery}
				label={W.search.label}
				placeholder={W.search.placeholder}
			/>
		</div>
	);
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

// A publication's masthead: the name on the left, season and search on the right, the sections under one hairline
const Masthead = ({
	view,
	section,
	onSection,
	query,
	onQuery,
	teamName,
	phase,
}: MastProps) => (
	<header className="ds-entity news-mast">
		<Surface name="EntityHeader">
			<div className="news-mast-top">
				<h1 className="news-logo">
					<BrandBadge />
					<span className="news-logo-word" aria-hidden="true">
						{W.logoWord}
					</span>
					<VisuallyHidden>{W.title}</VisuallyHidden>
				</h1>
				<div className="news-mast-actions">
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
					<SearchToggle query={query} onQuery={onQuery} />
				</div>
			</div>
			<div className="news-mast-nav">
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
				{phase ? (
					<p className="news-mast-phase">
						<Icon name="schedule" />
						{phase}
					</p>
				) : null}
			</div>
		</Surface>
	</header>
);

const Front = ({ items, ctx }: { items: Item[]; ctx: Ctx }) => {
	const { lead, second, headlines } = frontPage(items);
	if (!lead) {
		return null;
	}
	return (
		<Panel title={W.front.title}>
			<div className="news-front">
				<div className="news-front-main">
					<LeadStory item={lead} ctx={ctx} />
					{second ? <SecondStory item={second} ctx={ctx} /> : null}
				</div>
				{headlines.length > 0 ? (
					<aside className="news-side" aria-labelledby="news-side-title">
						<h3 id="news-side-title" className="news-side-title">
							{W.front.headlines}
						</h3>
						<ul>
							{headlines.map((item) => (
								<HeadlineItem key={item.key} item={item} ctx={ctx} />
							))}
						</ul>
						<TextLink href={`#${DESK_ID}`}>{W.front.all}</TextLink>
					</aside>
				) : null}
			</div>
		</Panel>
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

// The news desk: everything off the front page, newest first, one line a story
const Desk = ({ items, ctx }: { items: Item[]; ctx: Ctx }) => {
	const [kind, setKind] = useState<KindFilter>("all");
	const { shown, pager } = usePages(byKind(items, kind), PAGE_SIZE);
	return items.length === 0 ? null : (
		<div id={DESK_ID}>
			<Panel
				title={W.desk.title}
				actions={
					<KindSelect kinds={kindsIn(items)} value={kind} onChange={setKind} />
				}
			>
				<ul className="news-rows">
					{shown.map((item) => (
						<WireRow key={item.key} item={item} ctx={ctx} />
					))}
				</ul>
				{pager}
			</Panel>
		</div>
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
			<Panel>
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
	useTitleBar({
		title: copy.news.pageTitle,
		hideBar: true,
		dropdown: {
			fields: [
				{
					key: "team",
					options: { type: "teams", all: true, watch: true },
					value: view.team,
				},
				{ key: "season", options: { type: "seasons" }, value: view.season },
				{
					key: "level",
					options: dropdownOptions.newsLevels,
					value: view.level,
				},
				{
					key: "order",
					options: dropdownOptions.newestOldestFirst,
					value: view.order,
				},
			],
			view: "news",
		},
	});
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
				<CollegeDesk wire={view.college} query={query.trim()} />
			) : (
				<Stories view={view} section={section} query={query.trim()} />
			)}
		</Page>
	);
};

export default News;
