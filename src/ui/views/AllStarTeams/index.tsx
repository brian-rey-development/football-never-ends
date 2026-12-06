import type { View } from "@fne/contract";
import { Button, Grid, Page, PageHeader } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { richInline } from "../../util/richText.tsx";
import EditAllStars from "./EditAllStars.tsx";
import { RosterPanel } from "./RosterPanel.tsx";
import { useAllStarsState } from "./useAllStarsState.ts";

type Props = View<"allStarTeams">;

const goTo = (season: number) =>
	void realtimeUpdate([], helpers.leagueUrl(["all_star", "teams", season]));

const countPlayers = ({ teams, remaining }: Props) =>
	teams[0].length +
	teams[1].length +
	remaining.filter((p) => p.injury.gamesRemaining <= 0).length;

const gameLink = ({ finalized, gid, nextGameIsAllStar, season }: Props) => {
	if (nextGameIsAllStar) {
		return richInline(copy.allStarTeams.watch, {
			link: (
				<a href={helpers.leagueUrl(["daily_schedule"])}>
					{copy.allStarTeams.watchLink}
				</a>
			),
		});
	}
	if (finalized && gid !== undefined) {
		return richInline(copy.allStarTeams.over, {
			link: (
				<a href={helpers.leagueUrl(["game_log", "special", season, gid])}>
					{copy.allStarTeams.overLink}
				</a>
			),
		});
	}
	return null;
};

const sectionsOf = ({ teams, remaining, teamNames }: Props) => [
	{
		name: teamNames[0],
		players: teams[0],
		allowHealthy: true,
		allowInjured: false,
	},
	{
		name: teamNames[1],
		players: teams[1],
		allowHealthy: true,
		allowInjured: false,
	},
	{
		name: copy.allStarTeams.injured,
		players: remaining,
		allowHealthy: false,
		allowInjured: true,
	},
];

const AllStarTeams = (props: Props) => {
	const { season, teams, teamNames, remaining } = props;
	const state = useAllStarsState(props);
	if (state.editing) {
		return (
			<EditAllStars
				allPossiblePlayers={props.allPossiblePlayers}
				initialSections={sectionsOf(props)}
				onDone={() => state.setEditing(false)}
			/>
		);
	}
	return (
		<Page>
			<PageHeader
				title={copy.allStarTeams.title}
				meta={
					<>
						{fill(copy.allStarTeams.intro, { count: countPlayers(props) })}{" "}
						{gameLink(props)}
					</>
				}
				actions={
					<>
						<SeasonSelect value={season} onChange={goTo} />
						{state.canEdit ? (
							<Button onClick={() => state.setEditing(true)}>
								{copy.allStarTeams.edit}
							</Button>
						) : null}
					</>
				}
			/>
			<Grid>
				<RosterPanel
					title={teamNames[1]}
					players={teams[1]}
					season={season}
					span={6}
					numbered
				/>
				<RosterPanel
					title={teamNames[0]}
					players={teams[0]}
					season={season}
					span={6}
					numbered
				/>
				<RosterPanel
					title={copy.allStarTeams.injured}
					players={remaining}
					season={season}
					span={12}
					numbered={false}
				/>
			</Grid>
		</Page>
	);
};

export default AllStarTeams;
