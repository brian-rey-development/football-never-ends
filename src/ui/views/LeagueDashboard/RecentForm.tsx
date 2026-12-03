import { signed } from "@fne/kernel";
import { isGame, type ScheduleGame, type ScheduleSummary } from "@fne/football";
import {
	DivergingBar,
	EmptyState,
	Panel,
	StatGrid,
	TextLink,
	recordText,
	scoreText,
	type StatItem,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { teamSlug } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import { OutcomeLetter } from "../Schedule/Outcome.tsx";
import { copy, fill } from "../../copy.ts";
import { InkTeam } from "./InkTeam.tsx";

const RECENT = 5;

type Played = ScheduleGame & { result: NonNullable<ScheduleGame["result"]> };

const isPlayed = (game: ScheduleGame): game is Played =>
	game.result !== undefined;

const lastGames = (summary: ScheduleSummary): Played[] =>
	summary.rows.filter(isGame).filter(isPlayed).slice(-RECENT);

const marginOf = (game: Played) => game.result.pts - game.result.oppPts;

const countOf = (games: Played[], outcome: "W" | "L" | "T") =>
	games.filter((game) => game.result.outcome === outcome).length;

const weekText = (game: ScheduleGame) =>
	game.week === undefined
		? copy.terms.playoffs.label
		: fill(copy.leagueDashboard.form.week, { week: game.week });

const recordItem = (games: Played[], note: string): StatItem => ({
	label: copy.leagueDashboard.form.record,
	value: recordText(
		countOf(games, "W"),
		countOf(games, "L"),
		countOf(games, "T"),
	),
	note,
});

const differentialItem = (games: Played[], note: string): StatItem => {
	const margin = games.reduce((sum, game) => sum + marginOf(game), 0);
	return {
		label: copy.leagueDashboard.form.differential,
		value: (
			<span className={margin < 0 ? "ds-alert-text" : undefined}>
				{signed(margin, 0)}
			</span>
		),
		note,
	};
};

const figures = (games: Played[]): StatItem[] => {
	const note = fill(copy.leagueDashboard.form.lastGames, { n: games.length });
	return [recordItem(games, note), differentialItem(games, note)];
};

const boxScoreUrl = (tid: number, season: number, game: Played) =>
	helpers.leagueUrl(["game_log", teamSlug(tid), season, game.gid]);

const rosterUrl = (opp: TeamInfo | undefined, tid: number) =>
	opp ? helpers.leagueUrl(["roster", `${opp.abbrev}_${tid}`]) : undefined;

const Opponent = ({
	game,
	opp,
}: {
	game: Played;
	opp: TeamInfo | undefined;
}) => (
	<>
		<Text tone="muted">{game.home ? null : copy.gameShared.at}</Text>
		<InkTeam
			info={opp}
			name={opp ? `${opp.region} ${opp.name}` : ""}
			href={rosterUrl(opp, game.oppTid)}
		/>
	</>
);

const FORM = copy.leagueDashboard.form;

// The widest margin of these games fills one side, so the rows compare with each other
const MarginCell = ({ margin, max }: { margin: number; max: number }) => (
	<span className="ds-form-margin">
		<DivergingBar value={margin} max={max} tone="result" />
		<span className="ds-form-margin-value">{signed(margin, 0)}</span>
	</span>
);

const GameLine = ({
	game,
	opp,
	href,
	max,
}: {
	game: Played;
	opp: TeamInfo | undefined;
	href: string;
	max: number;
}) => (
	<li className="ds-form-line">
		<Text tone="muted">{weekText(game)}</Text>
		<span className="ds-form-opp">
			<Opponent game={game} opp={opp} />
		</span>
		<MarginCell margin={marginOf(game)} max={max} />
		<span className="ds-form-outcome">
			<OutcomeLetter outcome={game.result.outcome} />
			<a className="ds-ink-link ds-form-result" href={href}>
				{scoreText(game.result.pts, game.result.oppPts)}
			</a>
		</span>
	</li>
);

const GameHead = () => (
	<li className="ds-form-line ds-form-head" aria-hidden="true">
		<span>{FORM.columns.week}</span>
		<span>{FORM.columns.opponent}</span>
		<span>{FORM.columns.margin}</span>
		<span>{FORM.columns.result}</span>
	</li>
);

// Most recent first, one row per game, the margin drawn either side of zero in the row itself
const GameList = ({ games }: { games: Played[] }) => {
	const { teamInfoCache, userTid, season } = useLocal([
		"teamInfoCache",
		"userTid",
		"season",
	]);
	const max = Math.max(...games.map((game) => Math.abs(marginOf(game))));
	return (
		<ul className="ds-form-lines" aria-label={FORM.list}>
			<GameHead />
			{games.toReversed().map((game) => (
				<GameLine
					key={game.gid}
					game={game}
					opp={teamInfoCache[game.oppTid]}
					href={boxScoreUrl(userTid, season, game)}
					max={max}
				/>
			))}
		</ul>
	);
};

const RecentBody = ({ games }: { games: Played[] }) => (
	<>
		<StatGrid items={figures(games)} />
		<GameList games={games} />
	</>
);

export const hasRecentGames = (summary: ScheduleSummary) =>
	lastGames(summary).length > 0;

// How the team has played lately: the record and point differential over the last games, then the games themselves
export const RecentForm = ({ summary }: { summary: ScheduleSummary }) => {
	const games = lastGames(summary);
	return (
		<Panel
			title={copy.leagueDashboard.form.title}
			actions={
				<TextLink href={helpers.leagueUrl(["schedule"])}>
					{copy.schedule.title}
				</TextLink>
			}
		>
			{games.length === 0 ? (
				<EmptyState>{copy.leagueDashboard.form.empty}</EmptyState>
			) : (
				<RecentBody games={games} />
			)}
		</Panel>
	);
};
