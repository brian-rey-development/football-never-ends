import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { fill, uiStrings } from "../host.ts";
import { useSurfaceGuard } from "../layout/Layout.tsx";
import { scoreText } from "../text/format.ts";
import { Text } from "../text/Text.tsx";
import { TeamMark, type MarkSize, type MarkTeam } from "./TeamMark.tsx";

export type GameStatus = "scheduled" | "live" | "final";

// A strip is a small card for a row of games, a board spans a panel with the status between the teams, and a hero is the live match board
export type BoardSize = "strip" | "board" | "hero";

export type BoardSide = MarkTeam & {
	region: string;
	name: string;
	record?: string;
	score?: number;
	href?: string;
	// A strip card shows this when the region is too long for half a phone screen
	short?: string;
	// The line under the region on a strip card, in place of the record
	note?: string;
	// A hero shows these under the name and beside the score, such as timeouts left and the ball
	badge?: ReactNode;
	marker?: ReactNode;
	// The CSS color a hero washes this side with
	accent?: string;
};

// Sides read left to right on a board and hero, away team first as in every box score, and top to bottom on a strip
export type BoardGame = {
	status: GameStatus;
	detail: ReactNode;
	sides: readonly [BoardSide, BoardSide];
	href?: string;
	label?: string;
};

type Index = 0 | 1;

const MARK_SIZE: Record<"board" | "hero", MarkSize> = {
	board: "lg",
	hero: "xl",
};

const winnerOf = ({ status, sides: [a, b] }: BoardGame): Index | undefined => {
	if (
		status !== "final" ||
		a.score === undefined ||
		b.score === undefined ||
		a.score === b.score
	) {
		return undefined;
	}
	return a.score > b.score ? 0 : 1;
};

export const boardLabel = (away: BoardSide, home: BoardSide) =>
	away.score !== undefined && home.score !== undefined
		? `${away.abbrev} ${scoreText(away.score, home.score)} ${home.abbrev}`
		: fill(uiStrings().board.at, { away: away.abbrev, home: home.abbrev });

const StripLine = ({ side, won }: { side: BoardSide; won: boolean }) => {
	const note = side.note ?? side.record;
	return (
		<span className="ds-strip-line" data-won={won}>
			<TeamMark team={side} size="md" />
			<span className="ds-strip-team">
				<span className="ds-strip-name" data-short={side.short !== undefined}>
					<span className="ds-strip-full">{side.region}</span>
					{side.short ? (
						<span className="ds-strip-short">{side.short}</span>
					) : null}
				</span>
				{note ? <Text tone="sub">{note}</Text> : null}
			</span>
			{side.score === undefined ? null : (
				<span className="ds-strip-pts">{side.score}</span>
			)}
		</span>
	);
};

const StripCard = ({ game }: { game: BoardGame }) => {
	const winner = winnerOf(game);
	const body = (
		<>
			<span className="ds-strip-status">{game.detail}</span>
			<StripLine side={game.sides[0]} won={winner === 0} />
			<StripLine side={game.sides[1]} won={winner === 1} />
		</>
	);
	return game.href ? (
		<a className="ds-strip-card" href={game.href} aria-label={game.label}>
			{body}
		</a>
	) : (
		<div className="ds-strip-card">{body}</div>
	);
};

const accentStyle = (accent: string | undefined) =>
	accent ? ({ "--board-accent": accent } as CSSProperties) : undefined;

// A board reads the name and record as one phrase, and a hero sets them apart with space alone
const SubLine = ({
	side,
	size,
}: {
	side: BoardSide;
	size: "board" | "hero";
}) => {
	const parts = [side.name, side.record].filter(Boolean);
	return (
		<span className="ds-board-sub">
			{size === "board"
				? parts.join(", ")
				: parts.map((part) => (
						<span key={part} className="ds-board-sub-part">
							{part}
						</span>
					))}
		</span>
	);
};

const BoardTeam = ({
	side,
	size,
	index,
	lost,
}: {
	side: BoardSide;
	size: "board" | "hero";
	index: Index;
	lost: boolean;
}) => (
	<div
		className={clsx(
			"ds-board-team",
			index === 1 && "ds-board-home",
			lost && "ds-board-lost",
		)}
		style={accentStyle(side.accent)}
	>
		<TeamMark team={side} size={MARK_SIZE[size]} />
		<div className="ds-board-name" title={`${side.region} ${side.name}`}>
			<span className="ds-board-region">
				{side.href ? <a href={side.href}>{side.region}</a> : side.region}
			</span>
			<SubLine side={side} size={size} />
			{side.badge ? <span className="ds-board-badge">{side.badge}</span> : null}
		</div>
		{side.score === undefined ? null : (
			<span className="ds-board-score">
				{side.score}
				{side.marker ? (
					<span className="ds-board-marker">{side.marker}</span>
				) : null}
			</span>
		)}
	</div>
);

// Two teams facing each other. The loser's score dims once the game is final
export const Scoreboard = ({
	game,
	size = "board",
	below,
	foot,
}: {
	game: BoardGame;
	size?: BoardSize;
	// A hero shows these between its teams and the edge of the card
	below?: ReactNode;
	foot?: ReactNode;
}) => {
	useSurfaceGuard("Scoreboard");
	if (size === "strip") {
		return <StripCard game={game} />;
	}
	const winner = winnerOf(game);
	const [first, second] = game.sides;
	return (
		<section
			className="ds-board"
			data-size={size}
			aria-label={game.label ?? boardLabel(first, second)}
		>
			<div className="ds-board-main">
				<BoardTeam side={first} size={size} index={0} lost={winner === 1} />
				<div
					className={clsx(
						size === "hero" ? "ds-board-center" : "ds-board-status",
						size === "board" && game.status === "live" && "ds-board-live",
					)}
				>
					{game.detail}
				</div>
				<BoardTeam side={second} size={size} index={1} lost={winner === 0} />
			</div>
			{below}
			{foot ? <footer className="ds-board-foot">{foot}</footer> : null}
		</section>
	);
};
