import {
	ScoreSection,
	ScoreSections,
	ScoreTile,
	recordText,
	type TileBoxScore,
	type TileSide,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { gameHref, markOf, programHref, type BodyOf } from "./model.ts";

type Game = BodyOf<"scores">["weeks"][number]["games"][number];
type Side = Game["away"];

const text = copy.college.scores;
const NO_SECTION = "";

const sideOf = (side: Side): TileSide => ({
	team: markOf(side.abbrev),
	name: side.name,
	href: programHref(side.abbrev),
	record: recordText(side.won, side.lost),
	points: side.pts,
	rank:
		side.rank === undefined
			? undefined
			: { value: side.rank, label: fill(text.rankLabel, { rank: side.rank }) },
});

const boxOf = (game: Game, season: number): TileBoxScore => ({
	href: gameHref(season, game.week, game.home.abbrev),
	text: text.boxScore,
	label: fill(text.boxScoreLabel, {
		away: game.away.name,
		home: game.home.name,
	}),
});

const sectionsOf = (games: Game[]) => {
	const sections = new Map<string, Game[]>();
	for (const game of games) {
		const key = game.section ?? NO_SECTION;
		sections.set(key, [...(sections.get(key) ?? []), game]);
	}
	return [...sections];
};

type SectionProps = { section: string; games: Game[]; season: number };

const Section = ({ section, games, season }: SectionProps) => (
	<ScoreSection heading={section === NO_SECTION ? undefined : section}>
		{games.map((game) => (
			<ScoreTile
				key={`${game.home.ctid}-${game.away.ctid}`}
				away={sideOf(game.away)}
				home={sideOf(game.home)}
				kind={game.kind}
				box={boxOf(game, season)}
			/>
		))}
	</ScoreSection>
);

// The worker sorts a week with each postseason section together and the games to look at first, so the grid only cuts it where the section changes
export const Tiles = ({ games, season }: { games: Game[]; season: number }) => (
	<ScoreSections>
		{sectionsOf(games).map(([section, rows]) => (
			<Section key={section} section={section} games={rows} season={season} />
		))}
	</ScoreSections>
);
