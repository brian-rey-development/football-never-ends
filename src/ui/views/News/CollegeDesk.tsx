import {
	EmptyState,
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
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import type {
	CollegeStory,
	CollegeWire,
} from "../../../common/collegeWireTypes.ts";
import { markOf } from "../CollegeProgram/parts.tsx";
import {
	collegeDek,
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
		<TextLink href={collegeHref(story)}>{collegeHeadline(story)}</TextLink>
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

const Desk = ({
	stories,
	query,
}: {
	stories: CollegeStory[];
	query: string;
}) => {
	const { shown, pager } = usePages(stories, PAGE_SIZE, query, "college");
	return (
		<Panel
			title={W.desk.title}
			sub={fill(W.desk.count, { count: stories.length })}
			flush
		>
			<Table columns={COLUMNS} rows={shown} rowKey={(story) => story.key} />
			{pager}
		</Panel>
	);
};

const Empty = ({ text, season }: { text: string; season?: number }) => (
	<Panel title={W.desk.title}>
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

// College football as its own desk of the wire, kept apart from the pro league's stories
export const CollegeDesk = ({ wire, query }: DeskProps) => {
	if (!wire?.enabled) {
		return <Empty text={C.off} />;
	}
	const stories = wire.stories.filter((story) => matchesQuery(story, query));
	if (stories.length > 0) {
		return <Desk stories={stories} query={query} />;
	}
	return query === "" ? (
		<Empty text={C.empty} season={wire.season} />
	) : (
		<Empty text={W.empty} />
	);
};
