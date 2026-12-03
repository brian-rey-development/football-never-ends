import { teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import type { ScheduleGame, TeamForm } from "@fne/football";
import type { View } from "@fne/contract";
import {
	Cluster,
	Panel,
	Pregame,
	Tip,
	type PregameChance,
	type PregameInjury,
	type PregameLine,
	type PregameSide,
	type Span,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { percentText, recordText, weekLabel } from "./format.ts";
import { OutcomeLetter } from "./Outcome.tsx";
import type { TeamInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";

const HALF_POINT = 2;
const AVERAGE_DIGITS = 1;

type KeyPlayer = {
	pid: number;
	name: string;
	ratings: { pos: string };
	injury: { type: string; gamesRemaining: number };
};

export const keyPlayersFor = (
	topPlayers: View<"schedule">["topPlayers"],
	oppTid: number,
	gid: number,
): KeyPlayer[] => {
	const list = topPlayers.playersByTid[oppTid];
	return (list ?? []).toReversed();
};

const sideOf = (
	team: TeamInfo | undefined,
	tid: number,
	record: string | undefined,
): PregameSide => ({
	abbrev: team?.abbrev ?? copy.schedule.matchup.tbd,
	region: team?.region ?? copy.schedule.matchup.tbd,
	name: team?.name ?? "",
	imgURL: team?.imgURL,
	imgURLSmall: team?.imgURLSmall,
	color: team?.colors?.[0],
	record,
	href: team ? teamUrl("roster", tid) : undefined,
});

// The line belongs to the user's team and is negative when it is the favorite, so its sign picks which team the sentence names
const favoriteText = (
	line: number,
	self: TeamInfo | undefined,
	opp: TeamInfo | undefined,
) => {
	const points = Math.round(Math.abs(line) * HALF_POINT) / HALF_POINT;
	if (points === 0) {
		return copy.schedule.matchup.evenLine;
	}
	return fill(copy.schedule.matchup.favored, {
		team: (line < 0 ? self : opp)?.abbrev ?? copy.schedule.matchup.tbd,
		points,
	});
};

const ChanceLabel = () => (
	<Tip tip={copy.schedule.matchup.oddsTip}>
		{copy.schedule.matchup.projectedWin}
	</Tip>
);

const chanceSide = (value: number, mine: boolean) => ({
	value,
	text: percentText(value),
	tone: mine ? ("accent" as const) : ("grey" as const),
});

const chanceOf = (
	game: ScheduleGame,
	self: TeamInfo | undefined,
	opp: TeamInfo | undefined,
): PregameChance | undefined => {
	if (game.winProb === undefined) {
		return undefined;
	}
	const mine = chanceSide(game.winProb, true);
	const theirs = chanceSide(1 - game.winProb, false);
	return {
		away: game.home ? theirs : mine,
		home: game.home ? mine : theirs,
		label: <ChanceLabel />,
		favorite:
			game.line === undefined ? undefined : favoriteText(game.line, self, opp),
	};
};

const averageText = (value: number | undefined) =>
	value === undefined ? "" : value.toFixed(AVERAGE_DIGITS);

const FormLetters = ({ form }: { form: TeamForm }) =>
	form.lastFive.map((outcome, i) => (
		<OutcomeLetter key={i} outcome={outcome} />
	));

const winsOf = (form: TeamForm) =>
	form.lastFive.filter((outcome) => outcome === "W").length;

const betterOf = (
	away: number,
	home: number,
	higherIsBetter: boolean,
): PregameLine["better"] => {
	if (away === home) {
		return undefined;
	}
	return away > home === higherIsBetter ? "away" : "home";
};

type Scored = TeamForm & { ptsPerGame: number; oppPtsPerGame: number };

const isScored = (form: TeamForm | undefined): form is Scored =>
	form?.ptsPerGame !== undefined && form.oppPtsPerGame !== undefined;

const lineOf = (
	key: string,
	label: string,
	values: { away: number; home: number },
	higherIsBetter: boolean,
): PregameLine => ({
	key,
	label,
	away: averageText(values.away),
	home: averageText(values.home),
	better: betterOf(values.away, values.home, higherIsBetter),
});

const lastFiveLine = (away: TeamForm, home: TeamForm): PregameLine => ({
	key: "form",
	label: copy.schedule.header.lastFive,
	away: <FormLetters form={away} />,
	home: <FormLetters form={home} />,
	better: betterOf(winsOf(away), winsOf(home), true),
});

// Averages need a played game on both sides, so the comparison waits for one instead of showing blanks
const scoredLines = (away: Scored, home: Scored): PregameLine[] => [
	lineOf(
		"pts",
		copy.schedule.matchup.pointsPerGame,
		{ away: away.ptsPerGame, home: home.ptsPerGame },
		true,
	),
	lineOf(
		"oppPts",
		copy.schedule.matchup.pointsAllowed,
		{ away: away.oppPtsPerGame, home: home.oppPtsPerGame },
		false,
	),
	lastFiveLine(away, home),
];

const formLines = (
	away: TeamForm | undefined,
	home: TeamForm | undefined,
): PregameLine[] =>
	isScored(away) && isScored(home) ? scoredLines(away, home) : [];

// An injury before it is placed on a side of the board: which team it belongs to decides away or home
export type MatchupInjury = Omit<PregameInjury, "side"> & { tid: number };

// Without the full injury list, the opponent's key players that are hurt stand in for it
const injuriesFromKeyPlayers = (
	players: readonly KeyPlayer[],
	oppTid: number,
): MatchupInjury[] =>
	players
		.filter((p) => p.injury.gamesRemaining > 0)
		.map((p) => ({
			key: p.pid,
			tid: oppTid,
			name: p.name,
			pos: p.ratings.pos,
			games: p.injury.gamesRemaining,
			href: helpers.leagueUrl(["player", p.pid]),
		}));

const sided = (
	injuries: MatchupInjury[],
	game: ScheduleGame,
	tid: number,
): PregameInjury[] =>
	injuries.map(({ tid: injuryTid, ...injury }) => ({
		...injury,
		side: (injuryTid === tid) === game.home ? "home" : "away",
	}));

type MatchupProps = {
	game: ScheduleGame;
	isNext: boolean;
	tid: number;
	self: TeamInfo | undefined;
	opp: TeamInfo | undefined;
	selfRecord: string;
	forms: { self: TeamForm | undefined; opp: TeamForm | undefined };
	keyPlayers: readonly KeyPlayer[];
	injuries?: MatchupInjury[];
	span?: Span;
	action: ReactNode;
	godMode?: ReactNode;
};

const boardOf = ({ game, tid, self, opp, selfRecord, forms }: MatchupProps) => {
	const oppRecord = game.oppRecord ? recordText(game.oppRecord) : undefined;
	const mine = sideOf(self, tid, selfRecord);
	const theirs = sideOf(opp, game.oppTid, oppRecord);
	return game.home
		? { away: theirs, home: mine, lines: formLines(forms.opp, forms.self) }
		: { away: mine, home: theirs, lines: formLines(forms.self, forms.opp) };
};

const panelTitle = (isNext: boolean) =>
	isNext ? copy.schedule.matchup.nextGame : copy.schedule.matchup.title;

export const MatchupBlock = (props: MatchupProps) => {
	const { game, self, opp } = props;
	return (
		<Panel title={panelTitle(props.isNext)} span={props.span}>
			<Pregame
				{...boardOf(props)}
				week={weekLabel(game)}
				chance={chanceOf(game, self, opp)}
				injuries={sided(
					props.injuries ??
						injuriesFromKeyPlayers(props.keyPlayers, game.oppTid),
					game,
					props.tid,
				)}
			/>
			<Cluster>
				{props.godMode}
				{props.action}
			</Cluster>
		</Panel>
	);
};
