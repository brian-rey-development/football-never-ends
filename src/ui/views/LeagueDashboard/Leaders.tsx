import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { EmptyState, Meter, Panel, TextLink } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import type { Props } from "./types.ts";

type Leader = Props["teamLeaders"][number];
type LeagueLeader = Props["leagueLeaders"][number];

const STAT_NAME: Record<string, string> = copy.leagueDashboard.leaders.stats;

const yards = (value: number) => helpers.numberWithCommas(Math.round(value));

const noteOf = (team: Leader, league: LeagueLeader | undefined) => {
	if (!league) {
		return "";
	}
	return team.pid > 0 && league.pid === team.pid
		? copy.leagueDashboard.leaders.leadsLeague
		: fill(copy.leagueDashboard.leaders.leagueLeader, {
				value: yards(league.value),
				abbrev: league.abbrev,
			});
};

const LeaderHead = ({ team }: { team: Leader }) => (
	<span className="ds-leader-row">
		<a className="ds-ink-link" href={helpers.leagueUrl(["player", team.pid])}>
			{team.firstNameShort} {team.lastName}
		</a>
		<span className="ds-leader-value">{yards(team.value)}</span>
	</span>
);

const LeaderFace = ({ team }: { team: Leader }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<Avatar
			kind="player"
			face={team.face}
			imgURL={team.imgURL}
			colors={teamInfoCache[userTid]?.colors}
			number={team.jerseyNumber}
			frame="md"
		/>
	);
};

// The face beside the stat, the player and the figure, then the bar against the league leader
const LeaderItem = ({
	team,
	league,
}: {
	team: Leader;
	league: LeagueLeader | undefined;
}) => (
	<li className="ds-leader">
		<LeaderFace team={team} />
		<div className="ds-leader-body">
			<span className="ds-leader-stat">
				{STAT_NAME[team.stat] ?? team.stat}
			</span>
			<LeaderHead team={team} />
			<Meter
				value={team.value}
				domain={[0, Math.max(team.value, league?.value ?? 0)]}
				tone="accent"
			/>
			<span className="ds-leader-note">{noteOf(team, league)}</span>
		</div>
	</li>
);

// Before the first snap every leader is a zero, which says nothing, so the panel waits for real numbers
export const hasLeaders = (props: Props) =>
	props.teamLeaders.some((team) => team.value > 0);

const LeaderList = ({ props }: { props: Props }) => (
	<ul className="ds-leaders" aria-label={copy.leagueDashboard.leaders.label}>
		{props.teamLeaders.map((team) => (
			<LeaderItem
				key={team.stat}
				team={team}
				league={props.leagueLeaders.find((l) => l.stat === team.stat)}
			/>
		))}
	</ul>
);

export const LeadersPanel = ({ props }: { props: Props }) => (
	<Panel
		title={copy.leagueDashboard.leaders.title}
		actions={
			<TextLink href={helpers.leagueUrl(["leaders"])}>
				{copy.leagueDashboard.leaders.link}
			</TextLink>
		}
	>
		{hasLeaders(props) ? (
			<LeaderList props={props} />
		) : (
			<EmptyState>{copy.ds.empty.gamesYet}</EmptyState>
		)}
	</Panel>
);
