import { copy, fill } from "../../copy.ts";
import type {
	ProfileCollege,
	ProfileCollegeProgram,
	ProfileCollegeSeason,
} from "@fne/football";
import { Cluster, Table, Panel, TeamLabel, type Column, Text } from "@fne/ui";
import { programUrl, Stars } from "../CollegeProgram/parts.tsx";
import { awardText } from "./labels.ts";

const AWARD_SEPARATOR = ", ";

type StatPair = ProfileCollegeSeason["line"][number];

const PAIR_GAP = "\u2003";

// Each figure takes the width of its own text, so a long one such as "3,412 yds" never spills over the next, and a table cell keeps the line whole
export const CollegeLine = ({ line }: { line: StatPair[] }) => (
	<span>
		{line.map((pair, i) => (
			<span key={pair.unit}>
				{i > 0 ? PAIR_GAP : ""}
				{pair.value} <Text tone="muted">{pair.unit}</Text>
			</span>
		))}
	</span>
);

const Program = ({ program }: { program: ProfileCollegeProgram }) => {
	if (!program.abbrev) {
		return program.name;
	}
	const team = {
		abbrev: program.abbrev,
		imgURL: program.logo,
		color: program.color,
	};
	return (
		<TeamLabel
			team={team}
			name={program.name}
			href={programUrl(program.abbrev)}
		/>
	);
};

const ProgramCell = ({ row }: { row: ProfileCollegeSeason }) => (
	<>
		<Program program={row.program} />
		{row.transferredFrom ? (
			<Text tone="sub">
				{fill(copy.player.college.transferredFrom, {
					program: row.transferredFrom.name,
				})}
			</Text>
		) : null}
	</>
);

const lineColumns: Column<ProfileCollegeSeason>[] = [
	{
		key: "season",
		...copy.terms.season,
		align: "left",
		cell: (row) => row.season,
	},
	{
		key: "program",
		label: copy.player.college.program,
		align: "left",
		cell: (row) => <ProgramCell row={row} />,
	},
	{
		key: "class",
		label: copy.player.college.class,
		align: "left",
		cell: (row) => row.classLabel,
	},
	{ key: "gp", ...copy.players.shared.gp, cell: (row) => row.gp },
	{ key: "gs", ...copy.terms.gamesStarted, cell: (row) => row.gs },
	{
		key: "line",
		...copy.terms.stats,
		tip: copy.player.college.statsTip,
		align: "left",
		cell: (row) => (row.line.length > 0 ? <CollegeLine line={row.line} /> : ""),
	},
];

const advancedColumn: Column<ProfileCollegeSeason> = {
	key: "advanced",
	label: copy.collegePlayer.advanced.label,
	tip: copy.collegePlayer.advanced.tip,
	align: "left",
	cell: (row) => (row.metrics ? <CollegeLine line={row.metrics} /> : ""),
};

const awardsColumn: Column<ProfileCollegeSeason> = {
	key: "awards",
	label: copy.player.college.awards,
	tip: copy.player.college.awardsTip,
	align: "left",
	wrap: true,
	cell: (row) => row.awards.map(awardText).join(AWARD_SEPARATOR),
};

// No season of a player drafted before advanced stats were tracked has a figure, so he gets no empty column
const columnsFor = (seasons: ProfileCollegeSeason[]) => [
	...lineColumns,
	...(seasons.some((row) => row.metrics) ? [advancedColumn] : []),
	awardsColumn,
];

const RecruitMeta = ({ stars }: { stars: ProfileCollege["stars"] }) => (
	<Cluster gap="xs">
		<span>{copy.player.college.recruit}</span>
		<Stars count={stars} />
	</Cluster>
);

export const CollegeBlock = ({ college }: { college: ProfileCollege }) => (
	<Panel
		title={copy.player.college.title}
		meta={<RecruitMeta stars={college.stars} />}
		span={12}
	>
		<Table
			dense
			columns={columnsFor(college.seasons)}
			rows={college.seasons}
			rowKey={(row) => row.season}
		/>
	</Panel>
);
