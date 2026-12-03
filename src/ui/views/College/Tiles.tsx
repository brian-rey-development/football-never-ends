import { SectionHeading, TeamMark, recordText, VisuallyHidden } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { gameHref, markOf, programHref, type BodyOf } from "./model.ts";

type Game = BodyOf<"scores">["weeks"][number]["games"][number];
type Side = Game["away"];

const text = copy.college.scores;
const NO_SECTION = "";

const wins = (side: Side, other: Side) => side.pts > other.pts;

const RankSlot = ({ rank }: { rank: number | undefined }) => (
	<span className="cs-rank">
		{rank === undefined ? null : (
			<>
				<span aria-hidden="true">{rank}</span>
				<VisuallyHidden>{fill(text.rankLabel, { rank })}</VisuallyHidden>
			</>
		)}
	</span>
);

type RowProps = { side: Side; other: Side; ranked: boolean };

const TeamRow = ({ side, other, ranked }: RowProps) => (
	<div className="cs-row" data-won={wins(side, other)}>
		<TeamMark team={markOf(side.abbrev)} size="sm" />
		<span className="cs-name">
			{ranked ? <RankSlot rank={side.rank} /> : null}
			<a className="cs-school" href={programHref(side.abbrev)}>
				{side.name}
			</a>
			<span className="cs-record">{recordText(side.won, side.lost)}</span>
		</span>
		<span className="cs-pts">{side.pts}</span>
	</div>
);

const Foot = ({ game, season }: { game: Game; season: number }) => (
	<div className="cs-foot">
		<span>{game.kind}</span>
		<a
			href={gameHref(season, game.week, game.home.abbrev)}
			aria-label={fill(text.boxScoreLabel, {
				away: game.away.name,
				home: game.home.name,
			})}
		>
			{text.boxScore}
		</a>
	</div>
);

const Tile = ({ game, season }: { game: Game; season: number }) => {
	const ranked = game.home.rank !== undefined || game.away.rank !== undefined;
	return (
		<li className="cs-tile">
			<TeamRow side={game.away} other={game.home} ranked={ranked} />
			<TeamRow side={game.home} other={game.away} ranked={ranked} />
			<Foot game={game} season={season} />
		</li>
	);
};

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
	<section className="cs-section">
		{section === NO_SECTION ? null : <SectionHeading>{section}</SectionHeading>}
		<ul className="cs-grid">
			{games.map((game) => (
				<Tile
					key={`${game.home.ctid}-${game.away.ctid}`}
					game={game}
					season={season}
				/>
			))}
		</ul>
	</section>
);

// The worker sorts a week with each postseason section together and the games to look at first, so the grid only cuts it where the section changes
export const Tiles = ({ games, season }: { games: Game[]; season: number }) => (
	<div className="cs-sections">
		{sectionsOf(games).map(([section, rows]) => (
			<Section key={section} section={section} games={rows} season={season} />
		))}
	</div>
);
