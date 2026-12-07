import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { FaceConfig } from "facesjs";
import type { TeamNum } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import type { TeamLabel } from "./format.ts";
import {
	LeaderGroup,
	LeaderList,
	PlayerAvatar,
	type LeaderEntry,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";

const COLOR_COUNT = 3;

export type LeaderPlayer = {
	pid: number;
	name: string;
	pos: string;
	[stat: string]: unknown;
};

export type Pictures = Record<
	number,
	{ face: FaceConfig | undefined; imgURL: string | undefined }
>;

export type RosterTeam = TeamLabel & {
	colors: string[];
	players: readonly LeaderPlayer[];
};

export const stat = (p: LeaderPlayer, key: string) => {
	const value = p[key];
	return typeof value === "number" ? value : 0;
};

const teamColors = (colors: readonly string[]) =>
	colors.length >= COLOR_COUNT
		? ([colors[0], colors[1], colors[2]] as [string, string, string])
		: undefined;

// teams[1] is the visiting team, as everywhere in a game
const sideOf = (t: TeamNum) => (t === 1 ? "away" : "home");

export const LeaderAvatar = ({
	pid,
	team,
	t,
	pictures,
}: {
	pid: number;
	team: RosterTeam;
	t: TeamNum;
	pictures: Pictures | undefined;
}) => {
	const picture = pictures?.[pid];
	return (
		<PlayerAvatar>
			{picture ? (
				<Avatar
					kind="player"
					face={picture.face}
					imgURL={picture.imgURL}
					colors={teamColors(team.colors)}
					side={sideOf(t)}
				/>
			) : null}
		</PlayerAvatar>
	);
};

type Category = {
	id: "passing" | "rushing" | "receiving";
	title: string;
	yards: (p: LeaderPlayer) => number;
	detail: (p: LeaderPlayer) => string;
};

const extras = (p: LeaderPlayer, td: string, int?: string) =>
	[
		stat(p, td)
			? fill(copy.liveGame.leaders.touchdowns, { n: stat(p, td) })
			: undefined,
		int && stat(p, int)
			? fill(copy.liveGame.leaders.interceptions, { n: stat(p, int) })
			: undefined,
	].filter((v) => v !== undefined);

const CATEGORIES: Category[] = [
	{
		id: "passing",
		title: copy.terms.passing.label,
		yards: (p) => stat(p, "pssYds"),
		detail: (p) =>
			[
				`${stat(p, "pssCmp")}/${stat(p, "pss")}`,
				...extras(p, "pssTD", "pssInt"),
			].join(" · "),
	},
	{
		id: "rushing",
		title: copy.terms.rushing.label,
		yards: (p) => stat(p, "rusYds"),
		detail: (p) =>
			[
				fill(copy.liveGame.leaders.carries, { n: stat(p, "rus") }),
				...extras(p, "rusTD"),
			].join(" · "),
	},
	{
		id: "receiving",
		title: copy.terms.receiving.label,
		yards: (p) => stat(p, "recYds"),
		detail: (p) =>
			[
				fill(copy.liveGame.leaders.receptions, { n: stat(p, "rec") }),
				...extras(p, "recTD"),
			].join(" · "),
	},
];

const leaderOf = (team: RosterTeam, category: Category) =>
	team.players
		.filter(
			(p) =>
				category.yards(p) !== 0 ||
				(category.id === "passing" && stat(p, "pss") > 0),
		)
		.toSorted((a, b) => category.yards(b) - category.yards(a))[0];

const entryOf = (
	tn: TeamNum,
	team: RosterTeam,
	player: LeaderPlayer,
	category: Category,
	pictures: Pictures | undefined,
): LeaderEntry => ({
	key: player.pid,
	side: tn,
	avatar: (
		<LeaderAvatar pid={player.pid} team={team} t={tn} pictures={pictures} />
	),
	href: helpers.leagueUrl(["player", player.pid]),
	name: player.name,
	abbrev: team.abbrev,
	pos: player.pos,
	detail: category.detail(player),
	value: category.yards(player),
	unit: copy.liveGame.leaders.yds,
});

const entriesOf = (
	teams: readonly [RosterTeam, RosterTeam],
	category: Category,
	pictures: Pictures | undefined,
) =>
	([1, 0] as const).flatMap((tn) => {
		const player = leaderOf(teams[tn], category);
		return player ? [entryOf(tn, teams[tn], player, category, pictures)] : [];
	});

export const GameLeaders = ({
	teams,
	pictures,
}: {
	teams: readonly [RosterTeam, RosterTeam];
	pictures: Pictures | undefined;
}) => (
	<LeaderList>
		{CATEGORIES.map((category) => (
			<LeaderGroup
				key={category.id}
				title={category.title}
				none={copy.liveGame.leaders.none}
				entries={entriesOf(teams, category, pictures)}
			/>
		))}
	</LeaderList>
);
