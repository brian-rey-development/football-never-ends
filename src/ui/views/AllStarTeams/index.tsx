import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	ExplorerLayout,
	FilterBar,
	SearchField,
	Select,
	useViewState,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { AllStarTable, type RosterGroup } from "./AllStarTable.tsx";
import EditAllStars from "./EditAllStars.tsx";
import { useAllStarsState } from "./useAllStarsState.ts";

type Props = View<"allStarTeams">;

const ALL = "all";
const TEXT = copy.allStarTeams;

const goTo = (season: number) =>
	void realtimeUpdate([], helpers.leagueUrl(["all_star", "teams", season]));

const countPlayers = ({ teams, remaining }: Props) =>
	teams[0].length +
	teams[1].length +
	remaining.filter((p) => p.injury.gamesRemaining <= 0).length;

const groupsOf = ({ teams, teamNames, remaining }: Props): RosterGroup[] => [
	{
		group: { key: "second", label: teamNames[1], numbered: true },
		players: teams[1],
	},
	{
		group: { key: "first", label: teamNames[0], numbered: true },
		players: teams[0],
	},
	{
		group: { key: "injured", label: TEXT.injured, numbered: false },
		players: remaining,
	},
];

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
		name: TEXT.injured,
		players: remaining,
		allowHealthy: false,
		allowInjured: true,
	},
];

const GameAction = ({ props }: { props: Props }) => {
	if (props.nextGameIsAllStar) {
		return (
			<ButtonLink href={helpers.leagueUrl(["daily_schedule"])}>
				{TEXT.watchButton}
			</ButtonLink>
		);
	}
	if (props.finalized && props.gid !== undefined) {
		return (
			<ButtonLink
				href={helpers.leagueUrl([
					"game_log",
					"special",
					props.season,
					props.gid,
				])}
			>
				{TEXT.boxScoreButton}
			</ButtonLink>
		);
	}
	return null;
};

type FilterProps = {
	season: number;
	groups: RosterGroup[];
	query: string;
	onQuery: (query: string) => void;
	group: string;
	onGroup: (group: string) => void;
};

const Filters = ({
	season,
	groups,
	query,
	onQuery,
	group,
	onGroup,
}: FilterProps) => (
	<FilterBar
		search={
			<SearchField
				value={query}
				onChange={onQuery}
				label={TEXT.search.label}
				placeholder={TEXT.search.placeholder}
			/>
		}
	>
		<SeasonSelect value={season} onChange={goTo} />
		<Select
			aria-label={TEXT.groupFilter}
			value={group}
			onChange={(e) => onGroup(e.target.value)}
		>
			<option value={ALL}>{TEXT.allGroups}</option>
			{groups.map(({ group: g }) => (
				<option key={g.key} value={g.key}>
					{g.label}
				</option>
			))}
		</Select>
	</FilterBar>
);

const AllStarTeams = (props: Props) => {
	const state = useAllStarsState(props);
	const [query, setQuery] = useViewState("query", "");
	const [group, setGroup] = useViewState("group", ALL);
	const groups = groupsOf(props);
	const shown = groups.filter((g) => group === ALL || g.group.key === group);
	return (
		<ExplorerLayout
			header={{
				title: state.editing ? TEXT.edit : TEXT.title,
				meta: state.editing ? undefined : TEXT.rule,
				facts: state.editing
					? undefined
					: [{ label: TEXT.selected, value: countPlayers(props) }],
				actions: state.editing ? undefined : (
					<>
						<GameAction props={props} />
						{state.canEdit ? (
							<Button onClick={() => state.setEditing(true)}>
								{TEXT.edit}
							</Button>
						) : null}
					</>
				),
			}}
			filters={
				state.editing ? undefined : (
					<Filters
						season={props.season}
						groups={groups}
						query={query}
						onQuery={setQuery}
						group={group}
						onGroup={setGroup}
					/>
				)
			}
		>
			{state.editing ? (
				<EditAllStars
					allPossiblePlayers={props.allPossiblePlayers}
					initialSections={sectionsOf(props)}
					onDone={() => state.setEditing(false)}
				/>
			) : (
				<AllStarTable groups={shown} season={props.season} query={query} />
			)}
		</ExplorerLayout>
	);
};

export default AllStarTeams;
