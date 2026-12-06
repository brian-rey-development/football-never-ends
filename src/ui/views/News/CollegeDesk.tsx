import { Fragment } from "react";
import {
	Divider,
	EmptyState,
	GridColumn,
	Panel,
	Stack,
	Table,
	TeamMark,
	Text,
	TextLink,
	usePages,
	type Column,
} from "@fne/ui";
import { Rich } from "../../components/Rich.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import type {
	CollegeStory,
	CollegeWire,
} from "../../../common/collegeWireTypes.ts";
import { markOf } from "../CollegeProgram/parts.tsx";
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

type StoryProps = { story: CollegeStory };

const Headline = ({ story }: StoryProps) => (
	<strong>
		<a href={collegeHref(story)}>{collegeHeadline(story)}</a>
	</strong>
);

const Dek = ({ story }: StoryProps) => {
	const text = collegeDek(story);
	return text ? (
		<Text tone="sub" as="p">
			<Rich template={text} values={{}} />
		</Text>
	) : null;
};

const StoryBlock = ({ story }: StoryProps) => (
	<Stack gap="xs">
		<Text tone="sub">{collegeKicker(story)}</Text>
		<Headline story={story} />
		<Dek story={story} />
	</Stack>
);

const StoryList = ({ stories }: { stories: CollegeStory[] }) => (
	<Stack gap="md">
		{stories.map((story, i) => (
			<Fragment key={story.key}>
				{i > 0 ? <Divider /> : null}
				<StoryBlock story={story} />
			</Fragment>
		))}
	</Stack>
);

const Front = ({ stories }: { stories: CollegeStory[] }) => {
	const { lead, second, headlines } = collegeFront(stories);
	if (!lead) {
		return null;
	}
	return (
		<>
			<GridColumn span={headlines.length > 0 ? 8 : 12}>
				<Panel title={W.front.title}>
					<StoryList stories={second ? [lead, second] : [lead]} />
				</Panel>
			</GridColumn>
			{headlines.length > 0 ? (
				<GridColumn span={4}>
					<Panel title={W.front.headlines}>
						<StoryList stories={headlines} />
					</Panel>
				</GridColumn>
			) : null}
		</>
	);
};

const COLUMNS: Column<CollegeStory>[] = [
	{
		key: "program",
		label: W.desk.columns.program,
		align: "left",
		cell: (story) => {
			const program = collegeProgram(story);
			return program ? (
				<TeamMark team={markOf(program.abbrev)} size="md" />
			) : null;
		},
	},
	{
		key: "kind",
		label: W.desk.columns.kind,
		align: "left",
		cell: collegeKicker,
	},
	{
		key: "story",
		label: W.desk.columns.story,
		align: "left",
		fill: true,
		wrap: true,
		cell: (story) => (
			<Stack gap="xs">
				<Headline story={story} />
				<Dek story={story} />
			</Stack>
		),
	},
];

const Desk = ({ stories }: { stories: CollegeStory[] }) => {
	const { shown, pager } = usePages(stories, PAGE_SIZE);
	return stories.length === 0 ? null : (
		<Panel span={12} flush title={W.desk.title}>
			<Table columns={COLUMNS} rows={shown} rowKey={(story) => story.key} />
			{pager}
		</Panel>
	);
};

const Empty = ({ text, season }: { text: string; season?: number }) => (
	<Panel span={12}>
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
