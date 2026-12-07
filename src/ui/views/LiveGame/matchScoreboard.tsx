import {
	BallMark,
	BoardCenter,
	DriveText,
	LiveStatus,
	TimeoutDots,
	type BoardGame,
	type BoardSide,
} from "@fne/ui";
import { teamUrl } from "../../util/links.ts";
import { countText } from "../../../common/countText.ts";
import type { ReactNode } from "react";
import type { TeamNum } from "@fne/football";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "../../util/playback/downAndDistance.ts";
import type { Drive, Play } from "../../util/matchCenter/index.ts";
import { DriveTracker, driveText } from "./DriveTracker.tsx";
import type { TeamLabel } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const MAX_TIMEOUTS = 3;
const HALF_POINT = 2;
const EVEN_LINE = 0.25;

export type BoardTeam = TeamLabel & {
	tid: number;
	pts: number;
	won?: number;
	lost?: number;
	tied?: number;
	otl?: number;
	timeouts?: number;
	imgURL?: string;
	imgURLSmall?: string;
	season?: number;
};

type Teams = readonly [BoardTeam, BoardTeam];

const record = (t: BoardTeam) =>
	t.won === undefined
		? undefined
		: [t.won, t.lost, t.tied ? t.tied : undefined, t.otl ? t.otl : undefined]
				.filter((v) => v !== undefined)
				.join("-");

const Timeouts = ({ left, tn }: { left: number; tn: TeamNum }) => (
	<TimeoutDots
		side={tn}
		left={left}
		total={MAX_TIMEOUTS}
		title={fill(copy.liveGame.scoreboard.timeoutsLeft, {
			count: countText(left, copy.gameShared.units.timeout),
		})}
	/>
);

const sideOf = (
	team: BoardTeam,
	tn: TeamNum,
	hasBall: boolean,
	final: boolean,
): BoardSide => ({
	abbrev: team.abbrev,
	imgURL: team.imgURL,
	imgURLSmall: team.imgURLSmall,
	region: team.region,
	name: team.name,
	record: record(team),
	score: team.pts,
	href: teamUrl("roster", team.tid, team.season),
	accent: `var(--mc-t${tn})`,
	badge:
		team.timeouts === undefined || final ? undefined : (
			<Timeouts left={team.timeouts} tn={tn} />
		),
	marker: (
		<BallMark
			held={hasBall}
			title={
				hasBall
					? fill(copy.liveGame.scoreboard.hasBall, { abbrev: team.abbrev })
					: undefined
			}
		/>
	),
});

const roundHalf = (v: number) => Math.round(v * HALF_POINT) / HALF_POINT;

// spread is the expected margin for teams[0], so a negative one favors the away team
export const lineText = (
	spread: number,
	teams: readonly [TeamLabel, TeamLabel],
) => {
	if (Math.abs(spread) < EVEN_LINE) {
		return copy.liveGame.scoreboard.lineEven;
	}
	const favorite = teams[spread > 0 ? 0 : 1].abbrev;
	return fill(copy.liveGame.scoreboard.favored, {
		team: favorite,
		points: roundHalf(Math.abs(spread)),
	});
};

const downText = (play: Play) => {
	if (play.kind === "kickoff") {
		return copy.liveGame.play.kindText.kickoff;
	}
	if (play.kind === "conversion") {
		return copy.liveGame.play.kindText.conversion;
	}
	return formatDownAndDistance(play.down, play.toGo, play.scrimmage);
};

const situationText = (play: Play, teams: Teams) => {
	const own = teams[play.t].abbrev;
	const opp = teams[play.t === 0 ? 1 : 0].abbrev;
	const down = downText(play);
	return play.kind === "kickoff"
		? down
		: fill(copy.liveGame.scoreboard.situation, {
				down,
				pos: scrimmageToFieldPos(play.scrimmage, own, opp),
			});
};

const Center = ({
	period,
	time,
	live,
	gameOver,
	teams,
	summary,
}: {
	period: string;
	time: string;
	live: Play | undefined;
	gameOver: boolean;
	teams: Teams;
	summary: ReactNode;
}) => (
	<BoardCenter
		heading={gameOver ? copy.liveGame.matchCenter.final : period}
		clock={gameOver ? undefined : time}
		summary={summary}
		situation={live ? situationText(live, teams) : undefined}
	/>
);

// The middle of the board already says a finished game is final, so the footer only flags a live one
const footOf = ({
	live,
	drive,
	teams,
	gameOver,
	text,
	action,
}: {
	live: Play | undefined;
	drive: Drive | undefined;
	teams: Teams;
	gameOver: boolean;
	text: string;
	action: ReactNode;
}) => (
	<>
		<span>
			{gameOver ? null : (
				<LiveStatus>{copy.liveGame.scoreboard.live}</LiveStatus>
			)}
			{text}
		</span>
		{live && drive && drive.t === live.t && drive.plays > 0 ? (
			<DriveText side={drive.t}>{driveText(drive, teams)}</DriveText>
		) : null}
		{action}
	</>
);

type MatchState = {
	teams: Teams;
	period: string;
	time: string;
	current: Play | undefined;
	drive: Drive | undefined;
	gameOver: boolean;
	context: string;
	line: string | undefined;
	action?: ReactNode;
	// What a finished game shows between the two scores, such as its points by quarter
	summary?: ReactNode;
};

// The props of a hero Scoreboard for a football game, live or final. The away team, teams[1], reads on the left
export const matchScoreboard = ({
	teams,
	period,
	time,
	current,
	drive,
	gameOver,
	context,
	line,
	action,
	summary,
}: MatchState) => {
	const live = current && !gameOver ? current : undefined;
	const game: BoardGame = {
		status: gameOver ? "final" : "live",
		label: copy.liveGame.scoreboard.label,
		detail: (
			<Center
				period={period}
				time={time}
				live={live}
				gameOver={gameOver}
				teams={teams}
				summary={summary}
			/>
		),
		sides: [
			sideOf(teams[1], 1, live?.t === 1, gameOver),
			sideOf(teams[0], 0, live?.t === 0, gameOver),
		],
	};
	return {
		game,
		below: live ? <DriveTracker play={live} drive={drive} /> : null,
		foot: footOf({
			live,
			drive,
			teams,
			gameOver,
			text: [context, line].filter(Boolean).join(" · "),
			action,
		}),
	};
};
