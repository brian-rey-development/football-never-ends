import { EmptyState, Icon, Panel, TeamMark, TextLink, usePages } from "@fne/ui";
import { Rich } from "../../components/Rich.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import type {
	CollegeStory,
	CollegeWire,
} from "../../../common/collegeWireTypes.ts";
import { markOf } from "../CollegeProgram/parts.tsx";
import { CollegeArt } from "./CollegeArt.tsx";
import {
	collegeDek,
	collegeFront,
	collegeHeadline,
	collegeHref,
	collegeKicker,
	collegeProgram,
	matchesQuery,
} from "./college.ts";

const W = copy.news.wire;
const C = W.college;

const PAGE_SIZE = 30;
const DESK_ID = "college-desk";

type StoryProps = { story: CollegeStory };

const Headline = ({ story, level = 3 }: StoryProps & { level?: 2 | 3 }) => {
	const Tag = level === 2 ? "h2" : "h3";
	return (
		<Tag className="news-headline">
			<a href={collegeHref(story)}>{collegeHeadline(story)}</a>
		</Tag>
	);
};

const Kicker = ({ story }: StoryProps) => (
	<p className="news-kicker">{collegeKicker(story)}</p>
);

const Dek = ({ story }: StoryProps) => {
	const text = collegeDek(story);
	return text ? (
		<p className="news-dek">
			<Rich template={text} values={{}} />
		</p>
	) : null;
};

const Mark = ({ story }: StoryProps) => {
	const program = collegeProgram(story);
	return program ? (
		<TeamMark team={markOf(program.abbrev)} size="md" />
	) : (
		<span />
	);
};

const Lead = ({ story, level }: StoryProps & { level: 2 | 3 }) => (
	<article className={level === 2 ? "news-lead" : "news-second"}>
		{level === 2 ? <CollegeArt story={story} /> : null}
		<Kicker story={story} />
		<Headline story={story} level={level} />
		<Dek story={story} />
	</article>
);

const SideItem = ({ story }: StoryProps) => (
	<li className="news-side-item">
		<Kicker story={story} />
		<Headline story={story} />
		<Dek story={story} />
	</li>
);

const Side = ({ stories }: { stories: CollegeStory[] }) =>
	stories.length === 0 ? null : (
		<aside className="news-side" aria-labelledby="college-side-title">
			<h3 id="college-side-title" className="news-side-title">
				{W.front.headlines}
			</h3>
			<ul>
				{stories.map((story) => (
					<SideItem key={story.key} story={story} />
				))}
			</ul>
			<TextLink href={`#${DESK_ID}`}>{W.front.all}</TextLink>
		</aside>
	);

const Front = ({ stories }: { stories: CollegeStory[] }) => {
	const { lead, second, headlines } = collegeFront(stories);
	return lead ? (
		<Panel title={W.front.title}>
			<div className="news-front">
				<div className="news-front-main">
					<Lead story={lead} level={2} />
					{second ? <Lead story={second} level={3} /> : null}
				</div>
				<Side stories={headlines} />
			</div>
		</Panel>
	) : null;
};

// One entry of the college wire: the program's logo, the kind, the headline and the line that says what happened
const Row = ({ story }: StoryProps) => (
	<li className="news-row" data-linked>
		<Mark story={story} />
		<div className="news-row-text">
			<p className="news-row-meta">{collegeKicker(story)}</p>
			<Headline story={story} />
			<Dek story={story} />
		</div>
		<Icon name="chevronRight" />
	</li>
);

const Desk = ({ stories }: { stories: CollegeStory[] }) => {
	const { shown, pager } = usePages(stories, PAGE_SIZE);
	return stories.length === 0 ? null : (
		<div id={DESK_ID}>
			<Panel title={W.desk.title}>
				<ul className="news-rows">
					{shown.map((story) => (
						<Row key={story.key} story={story} />
					))}
				</ul>
				{pager}
			</Panel>
		</div>
	);
};

const Empty = ({ text, season }: { text: string; season?: number }) => (
	<Panel>
		<EmptyState>{text}</EmptyState>
		{season === undefined ? null : (
			<TextLink
				href={helpers.leagueUrl([
					"news",
					"all",
					season - 1,
					"college",
					"newest",
				])}
			>
				{C.lastSeason}
			</TextLink>
		)}
	</Panel>
);

type DeskProps = { wire: CollegeWire | undefined; query: string };

const Stories = ({
	stories,
	query,
}: {
	stories: CollegeStory[];
	query: string;
}) =>
	query === "" ? (
		<>
			<Front stories={stories} />
			<Desk stories={collegeFront(stories).rest} />
		</>
	) : (
		<Desk key={query} stories={stories} />
	);

// College football as its own desk of the wire, kept apart from the pro league's stories
export const CollegeDesk = ({ wire, query }: DeskProps) => {
	if (!wire?.enabled) {
		return <Empty text={C.off} />;
	}
	const stories = wire.stories.filter((story) => matchesQuery(story, query));
	if (stories.length > 0) {
		return <Stories stories={stories} query={query} />;
	}
	return query === "" ? (
		<Empty text={C.empty} season={wire.season} />
	) : (
		<Empty text={W.empty} />
	);
};
