import clsx from "clsx";
import type { ReactNode, Ref } from "react";
import { TeamInk, type MatchSide } from "./MatchParts.tsx";

export type FeedLevel = "score" | "turnover" | "big" | "routine";

export type FeedResultTone = "team" | "loss";

// The play by play, a stack of drive groups with the newest on top. The ref lets the page scroll the feed back to its top
export const FeedList = ({
	listRef,
	children,
}: {
	listRef?: Ref<HTMLDivElement>;
	children: ReactNode;
}) => (
	<div className="mc-feed" ref={listRef}>
		{children}
	</div>
);

// One possession of the feed, which folds its plays under a head and stays open while it is live
export const FeedGroup = ({
	side,
	live,
	head,
	children,
}: {
	side: MatchSide;
	live: boolean;
	head: ReactNode;
	children: ReactNode;
}) => (
	<details open={live} className={clsx("mc-group", `t${side}`, live && "live")}>
		{head}
		<ol>{children}</ol>
	</details>
);

type FeedHeadProps = {
	team: ReactNode;
	drive: ReactNode;
	meta: ReactNode;
	result: ReactNode;
	resultTone?: FeedResultTone;
};

const resultClass = (tone?: FeedResultTone) =>
	clsx("res", tone === "team" && "mc-team-ink", tone === "loss" && "ds-loss");

// The line that stays visible when a group is folded, with the team and drive, the running facts and the result. A scoring result takes the team ink and a loss takes the loss tone
export const FeedGroupHead = ({
	team,
	drive,
	meta,
	result,
	resultTone,
}: FeedHeadProps) => (
	<summary>
		<span className="who">
			<TeamInk strong>{team}</TeamInk>
			{drive}
		</span>
		<span className="meta">{meta}</span>
		<span className={resultClass(resultTone)}>{result}</span>
	</summary>
);

type PlayWordsProps = {
	title: ReactNode;
	context: ReactNode;
	score?: ReactNode;
};

const PlayWords = ({ title, context, score }: PlayWordsProps) => (
	<div>
		<p className="what">{title}</p>
		<p className="ctx">{context}</p>
		{score === undefined ? null : <p className="sc">{score}</p>}
	</div>
);

type FeedPlayProps = PlayWordsProps & {
	side: MatchSide;
	level: FeedLevel;
	clock: ReactNode;
	icon: ReactNode;
	yards: ReactNode;
};

// One finished play of the feed with its clock, icon, words and yards. A score also names the score after it
export const FeedPlay = ({
	side,
	level,
	clock,
	icon,
	title,
	context,
	score,
	yards,
}: FeedPlayProps) => (
	<li className={`mc-play ${level} t${side}`}>
		<time>{clock}</time>
		{icon}
		<PlayWords title={title} context={context} score={score} />
		<span className="yds">{yards}</span>
	</li>
);

type FeedLivePlayProps = {
	side: MatchSide;
	clock: ReactNode;
	title: ReactNode;
	context: ReactNode;
};

// The play being run now, marked with a pulsing dot until it resolves
export const FeedLivePlay = ({
	side,
	clock,
	title,
	context,
}: FeedLivePlayProps) => (
	<li className={`mc-play live t${side}`}>
		<time>{clock}</time>
		<i className="mc-live-dot" aria-hidden />
		<PlayWords title={title} context={context} />
		<span className="yds" />
	</li>
);
