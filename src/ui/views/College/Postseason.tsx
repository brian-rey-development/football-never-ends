import {
	Bracket,
	EmptyState,
	Grid,
	Panel,
	TeamLabel,
	type BracketRound,
	type BracketTeam,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GameTable } from "./Parts.tsx";
import {
	LAST_REGULAR_WEEK,
	markOf,
	programHref,
	type BodyOf,
} from "./model.ts";

type Postseason = BodyOf<"postseason">;
type Bracket = NonNullable<Postseason["bracket"]>;
type Side = NonNullable<Bracket["rounds"][number]["slots"][number]["teams"][0]>;

const FULL_FIELD = 12;
const text = copy.college.postseason;

const teamOf = (side: Side | undefined): BracketTeam | undefined =>
	side && {
		key: side.ctid,
		seed: side.seed,
		team: markOf(side.abbrev),
		name: side.name,
		short: side.abbrev,
		href: programHref(side.abbrev),
		score: side.pts,
		outcome: side.outcome,
	};

const roundsOf = (bracket: Bracket): BracketRound[] =>
	bracket.rounds.map((round) => ({
		key: round.key,
		label: round.label,
		series: round.slots.map((slot, i) => ({
			key: `${round.key}-${i}`,
			teams: [teamOf(slot.teams[0]), teamOf(slot.teams[1])],
			missing: slot.bye ? text.bye : text.toBeDecided,
		})),
	}));

const BracketPanel = ({
	body,
	bracket,
}: {
	body: Postseason;
	bracket: Bracket;
}) => (
	<Panel
		title={text.bracket}
		sub={fill(
			body.field.length === FULL_FIELD ? text.fieldWithByes : text.field,
			{ count: body.field.length },
		)}
	>
		<Bracket
			label={text.bracket}
			layout="forward"
			rounds={roundsOf(bracket)}
			champion={
				bracket.champion ? (
					<TeamLabel
						team={markOf(bracket.champion.abbrev)}
						name={bracket.champion.name}
						href={programHref(bracket.champion.abbrev)}
					/>
				) : undefined
			}
		/>
	</Panel>
);

const Waiting = () => (
	<Panel title={copy.college.league.tabs.postseason}>
		<EmptyState>{fill(text.waiting, { week: LAST_REGULAR_WEEK })}</EmptyState>
	</Panel>
);

const GamesPanel = ({
	title,
	games,
	season,
}: {
	title: string;
	games: Postseason["titleGames"];
	season: number;
}) =>
	games.length === 0 ? null : (
		<Panel title={title} span={6} flush>
			<GameTable
				rows={games.map((game) => ({ ...game, kind: game.label }))}
				season={season}
			/>
		</Panel>
	);

export const postseasonParts = (body: Postseason, season: number) => {
	if (!body.started) {
		return { main: <Waiting /> };
	}
	return {
		main: body.bracket ? (
			<BracketPanel body={body} bracket={body.bracket} />
		) : undefined,
		rows: (
			<Grid>
				<GamesPanel
					title={text.titleGames}
					games={body.titleGames}
					season={season}
				/>
				<GamesPanel title={text.bowls} games={body.bowls} season={season} />
			</Grid>
		),
	};
};
