import {
	EmptyState,
	Panel,
	StatGrid,
	TableShell,
	TextLink,
	recordText,
	type StatItem,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import { InkTeam } from "./InkTeam.tsx";
import type { Props } from "./types.ts";

type SeedTeam = Props["confOrAllTeams"][number];

const SEEDS_AROUND = 3;
const WINDOW = SEEDS_AROUND * 2 + 1;

// Three seeds above and three below the team, kept at the same size when the team sits at either edge. The first team out and the last seed always join it when it is near the line, so the cutoff is on screen
const windowAround = (
	teams: SeedTeam[],
	userTid: number,
	seeds: number,
): SeedTeam[] => {
	const index = teams.findIndex((t) => t.tid === userTid);
	const start = Math.max(
		0,
		Math.min(index - SEEDS_AROUND, teams.length - WINDOW),
	);
	const end = start + WINDOW;
	// Indexes seeds - 1 and seeds are the last seed and the first team out
	return teams.slice(
		start === seeds ? seeds - 1 : start,
		end === seeds ? seeds + 1 : end,
	);
};

const statusText = (team: SeedTeam, seeds: number) => {
	const clinch = team.seasonAttrs.clinchedPlayoffs;
	if (clinch) {
		return copy.standings.clinch[clinch];
	}
	return team.rank <= seeds
		? copy.leagueDashboard.playoff.inPosition
		: copy.leagueDashboard.playoff.outside;
};

// Seeds are counted within a conference only when the league plays it that way
const inConference = (props: Props) =>
	props.playoffsByConf !== false && props.confName !== undefined;

const figures = (props: Props, team: SeedTeam): StatItem[] => [
	{
		label: inConference(props)
			? copy.leagueDashboard.playoff.position
			: copy.leagueDashboard.playoff.positionLeague,
		value: fill(copy.leagueDashboard.playoff.positionValue, {
			rank: helpers.ordinal(team.rank),
			total: props.confSize,
		}),
	},
	{
		label: copy.leagueDashboard.playoff.status,
		value: statusText(team, props.maxPlayoffSeed),
	},
];

const CutoffRow = () => (
	<tr className="ds-cutoff">
		<td colSpan={3}>
			<span>{copy.leagueDashboard.playoff.cutoff}</span>
		</td>
	</tr>
);

const SeedRow = ({ team, subject }: { team: SeedTeam; subject: boolean }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { abbrev, region, name, won, lost, tied } = team.seasonAttrs;
	return (
		<tr className={subject ? "ds-subject" : undefined}>
			<td className="ds-left">{team.rank}</td>
			<td className="ds-left">
				<InkTeam
					info={teamInfoCache[team.tid]}
					name={`${region} ${name}`}
					href={helpers.leagueUrl(["roster", `${abbrev}_${team.tid}`])}
				/>
			</td>
			<td>{recordText(won, lost, tied)}</td>
		</tr>
	);
};

const SeedHead = () => (
	<thead>
		<tr>
			<th className="ds-left">{copy.powerRankings.columns.rank}</th>
			<th className="ds-left">{copy.terms.team.label}</th>
			<th>{copy.terms.record.label}</th>
		</tr>
	</thead>
);

const SeedTable = ({ props, teams }: { props: Props; teams: SeedTeam[] }) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<TableShell dense>
			<SeedHead />
			<tbody aria-label={copy.leagueDashboard.playoff.label}>
				{teams.flatMap((team) => [
					...(team.rank === props.maxPlayoffSeed + 1
						? [<CutoffRow key="cut" />]
						: []),
					<SeedRow key={team.tid} team={team} subject={team.tid === userTid} />,
				])}
			</tbody>
		</TableShell>
	);
};

const PlayoffBody = ({ props, user }: { props: Props; user: SeedTeam }) => {
	const { userTid } = useLocal(["userTid"]);
	const teams = windowAround(
		props.confOrAllTeams,
		userTid,
		props.maxPlayoffSeed,
	);
	return (
		<>
			<StatGrid size="sm" columns={2} items={figures(props, user)} />
			<SeedTable props={props} teams={teams} />
		</>
	);
};

const StandingsLink = () => (
	<TextLink href={helpers.leagueUrl(["standings"])}>
		{copy.leagueDashboard.playoff.link}
	</TextLink>
);

// Where the team stands in the race for a seed: the places around it and the line that separates in from out
export const PlayoffPicture = ({ props }: { props: Props }) => {
	const { userTid } = useLocal(["userTid"]);
	const user = props.confOrAllTeams.find((t) => t.tid === userTid);
	const started = props.won + props.lost + props.tied > 0;
	return (
		<Panel
			title={copy.leagueDashboard.playoff.title}
			actions={<StandingsLink />}
		>
			{user && started ? (
				<PlayoffBody props={props} user={user} />
			) : (
				<EmptyState>{copy.leagueDashboard.playoff.empty}</EmptyState>
			)}
		</Panel>
	);
};
