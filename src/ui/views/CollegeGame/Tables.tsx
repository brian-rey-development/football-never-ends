import { useState } from "react";
import {
	Panel,
	Table,
	TeamMark,
	TextButton,
	TextLink,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { SECTIONS, teamTotal, type Section } from "../LiveGame/BoxScore.tsx";
import type { LeaderPlayer } from "../LiveGame/Leaders.tsx";
import { markOf } from "../College/model.ts";
import type { Category, Game, Team } from "./model.ts";

const B = copy.college.box;
const MIN_ROWS_FOR_TOTAL = 1;
// Long lists such as the defense start at the leaders and open on demand
const VISIBLE_ROWS = 8;

const sectionOf = (category: Category) =>
	SECTIONS.find((section) => section.id === category);

const leaderOf = (p: Team["groups"][Category][number]): LeaderPlayer => ({
	...p.stats,
	pid: p.pid,
	name: p.name,
	pos: p.pos,
});

const playerColumn = (total: boolean): Column<LeaderPlayer> => ({
	key: "player",
	label: copy.terms.player.label,
	align: "left",
	cell: (p) => (
		<TextLink href={helpers.leagueUrl(["college_player", p.pid])}>
			{p.name}
		</TextLink>
	),
	total: total ? copy.terms.team.label : undefined,
});

const columnsOf = (
	section: Section,
	players: LeaderPlayer[],
): Column<LeaderPlayer>[] => {
	const total = section.total === true && players.length > MIN_ROWS_FOR_TOTAL;
	const sum = total ? teamTotal(players) : undefined;
	return [
		playerColumn(total),
		...section.columns.map((c, i): Column<LeaderPlayer> => ({
			key: `${i}`,
			label: c.label,
			tip: c.title,
			cell: (p) => c.value(p),
			total: sum ? c.value(sum) : undefined,
		})),
	];
};

// A team's table for one category, long lists such as the defense start at the leaders and open on demand
const TeamBoxPanel = ({ section, team }: { section: Section; team: Team }) => {
	const [open, setOpen] = useState(false);
	const players = team.groups[section.id as Category].map(leaderOf);
	const long = players.length > VISIBLE_ROWS;
	return (
		<Panel
			media={<TeamMark team={markOf(team.abbrev)} size="sm" />}
			title={team.name}
			meta={B.categories[section.id as Category]}
			flush
			actions={
				long ? (
					<TextButton onClick={() => setOpen(!open)}>
						{open ? B.showFewer : fill(B.showAll, { count: players.length })}
					</TextButton>
				) : undefined
			}
		>
			<Table
				dense
				columns={columnsOf(section, players)}
				rows={open || !long ? players : players.slice(0, VISIBLE_ROWS)}
				rowKey={(p) => p.pid}
				empty={copy.liveGame.boxScore.none}
			/>
		</Panel>
	);
};

const hasRows = (category: Category, game: Game) =>
	[game.away, game.home].some((team) => team.groups[category].length > 0);

// One category for both teams, one table under the other so every column keeps its room
export const SideBySide = ({
	game,
	category,
}: {
	game: Game;
	category: Category;
}) => {
	const section = sectionOf(category);
	return section ? (
		<>
			<TeamBoxPanel section={section} team={game.away} />
			<TeamBoxPanel section={section} team={game.home} />
		</>
	) : null;
};

const FULL_REPORT: Category[] = [
	"passing",
	"rushing",
	"receiving",
	"defense",
	"kicking",
	"returns",
];

// The traditional box score, every category the game recorded, with the team totals under each table
export const BoxTables = ({ game }: { game: Game }) => (
	<>
		{FULL_REPORT.filter((category) => hasRows(category, game)).map(
			(category) => (
				<SideBySide key={category} game={game} category={category} />
			),
		)}
	</>
);

export const categoryHasRows = hasRows;
