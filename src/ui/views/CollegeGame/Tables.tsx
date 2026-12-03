import { useState } from "react";
import clsx from "clsx";
import { Table, Panel, Split, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { SECTIONS, teamTotal, type Section } from "../LiveGame/BoxScore.tsx";
import type { LeaderPlayer } from "../LiveGame/Leaders.tsx";
import type { Category, Game, Side, Team } from "./model.ts";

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
		<a
			className="cg-player"
			href={helpers.leagueUrl(["college_player", p.pid])}
		>
			{p.name}
		</a>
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

const MoreRows = ({
	open,
	count,
	onToggle,
}: {
	open: boolean;
	count: number;
	onToggle: () => void;
}) => (
	<button type="button" className="cg-more" onClick={onToggle}>
		{open ? B.showFewer : fill(B.showAll, { count })}
	</button>
);

const SideTable = ({
	section,
	team,
	side,
}: {
	section: Section;
	team: Team;
	side: Side;
}) => {
	const [open, setOpen] = useState(false);
	const players = team.groups[section.id as Category].map(leaderOf);
	const long = players.length > VISIBLE_ROWS;
	return (
		<div className="cg-side">
			<div className={clsx("cg-band", `cg-${side}`)}>{team.name}</div>
			<div className="ds-column-table">
				<Table
					dense
					columns={columnsOf(section, players)}
					rows={open || !long ? players : players.slice(0, VISIBLE_ROWS)}
					rowKey={(p) => p.pid}
					empty={copy.liveGame.boxScore.none}
				/>
			</div>
			{long ? (
				<MoreRows
					open={open}
					count={players.length}
					onToggle={() => setOpen(!open)}
				/>
			) : null}
		</div>
	);
};

const hasRows = (category: Category, game: Game) =>
	[game.away, game.home].some((team) => team.groups[category].length > 0);

// One category for both teams, side by side
export const SideBySide = ({
	game,
	category,
}: {
	game: Game;
	category: Category;
}) => {
	const section = sectionOf(category);
	return section ? (
		<Split>
			<SideTable section={section} team={game.away} side="away" />
			<SideTable section={section} team={game.home} side="home" />
		</Split>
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
				<Panel key={category} title={B.categories[category]} span={12}>
					<SideBySide game={game} category={category} />
				</Panel>
			),
		)}
	</>
);

export const categoryHasRows = hasRows;
