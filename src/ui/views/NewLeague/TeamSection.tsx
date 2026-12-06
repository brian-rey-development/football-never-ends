import type { Dispatch } from "react";
import { Button, Cluster, Stack, TeamGrid, TeamHero } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { choice } from "../../../common/random.ts";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import type { Screen } from "./animation.ts";
import type { Action } from "./newLeagueReducer.ts";
import {
	marketRank,
	teamFullName,
	teamMarkOf,
	teamSections,
} from "./teamChoices.ts";

type TeamProps = {
	tid: number;
	displayedTeams: NewLeagueTeam[];
	confs: Conf[];
	divs: Div[];
	canEditTeams: boolean;
	disabled: boolean;
	equalizeRegions: boolean;
	dispatch: Dispatch<Action>;
	setCurrentScreen: (screen: Screen) => void;
};

const FACTS = copy.newLeague.facts;

const marketText = (
	team: NewLeagueTeam,
	{ displayedTeams, equalizeRegions }: TeamProps,
) =>
	equalizeRegions
		? FACTS.marketEqual
		: fill(FACTS.marketValue, marketRank(team, displayedTeams));

const heroFacts = (team: NewLeagueTeam, props: TeamProps) => [
	{
		label: FACTS.conference,
		value: props.confs.find((c) => c.cid === team.cid)?.name ?? "",
	},
	{
		label: FACTS.division,
		value: props.divs.find((d) => d.did === team.did)?.name ?? "",
	},
	{ ...FACTS.market, value: marketText(team, props) },
];

export const TeamSectionActions = (props: TeamProps) => (
	<Cluster gap="sm">
		<Button
			variant="quiet"
			disabled={props.disabled}
			onClick={() =>
				props.dispatch({
					type: "setTid",
					tid: choice(props.displayedTeams).tid,
				})
			}
		>
			{copy.newLeague.randomTeam}
		</Button>
		{props.canEditTeams ? (
			<Button
				disabled={props.disabled}
				onClick={() => props.setCurrentScreen("teams")}
			>
				{copy.newLeague.editTeams}
			</Button>
		) : null}
	</Cluster>
);

// The team the user will run, shown large, above every team of the league as a logo to pick by sight
export const TeamSection = (props: TeamProps) => {
	const team = props.displayedTeams.find((t) => t.tid === props.tid);
	return (
		<Stack gap="lg">
			{team ? (
				<TeamHero
					team={teamMarkOf(team)}
					name={teamFullName(team)}
					facts={heroFacts(team, props)}
				/>
			) : null}
			<TeamGrid
				label={copy.newLeague.teams}
				sections={teamSections(
					props.displayedTeams,
					props.confs,
					props.divs,
					copy.newLeague.otherTeams,
				)}
				value={props.tid}
				onChange={(tid) => props.dispatch({ type: "setTid", tid })}
				disabled={props.disabled}
			/>
		</Stack>
	);
};
