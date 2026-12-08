import clsx from "clsx";
import type { ReactNode, Ref } from "react";
import { TeamInk, type MatchSide } from "./MatchParts.tsx";

export type FeedLevel = "score" | "turnover" | "big" | "routine";

export type FeedResultTone = "team" | "loss";

export type FeedTag = {
	label: string;
	tone: "score" | "loss" | "gain" | "plain";
};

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
	logo?: string;
	drive: ReactNode;
	meta: ReactNode;
	result: ReactNode;
	resultTone?: FeedResultTone;
	// Where the possession started and where it stands, as shares of the field from the offense's goal line
	span?: { start: number; end: number };
};

const percent = (share: number) => `${share}%`;

const DriveSpan = ({ start, end }: { start: number; end: number }) => (
	<span className={clsx("span", end < start && "back")} aria-hidden>
		<i
			style={{
				left: percent(Math.min(start, end)),
				width: percent(Math.abs(end - start)),
			}}
		/>
		<b style={{ left: percent(start) }} />
	</span>
);

// The card that stays visible when a possession is folded: who has the ball, how far they have gone and how it ended
export const FeedGroupHead = ({
	team,
	logo,
	drive,
	meta,
	result,
	resultTone,
	span,
}: FeedHeadProps) => (
	<summary>
		<span className="who">
			{logo ? <img src={logo} alt="" /> : null}
			<TeamInk strong>{team}</TeamInk>
			<span>{drive}</span>
		</span>
		{result ? <span className={clsx("res", resultTone)}>{result}</span> : null}
		<span className="meta">{meta}</span>
		{span ? <DriveSpan {...span} /> : null}
	</summary>
);

// A new quarter, set between the possessions either side of it
export const FeedBreak = ({ children }: { children: ReactNode }) => (
	<p className="mc-feed-break">{children}</p>
);

type PlayWordsProps = {
	situation?: ReactNode;
	title: ReactNode;
	context?: ReactNode;
	tags?: readonly FeedTag[];
	score?: ReactNode;
};

const PlayTags = ({ tags }: { tags: readonly FeedTag[] }) => (
	<p className="tags">
		{tags.map((tag) => (
			<span key={tag.label} className={tag.tone}>
				{tag.label}
			</span>
		))}
	</p>
);

const PlayWords = ({
	situation,
	title,
	context,
	tags = [],
	score,
}: PlayWordsProps) => (
	<div className="words">
		{situation ? <p className="sit">{situation}</p> : null}
		<p className="what">{title}</p>
		{context ? <p className="ctx">{context}</p> : null}
		{tags.length > 0 ? <PlayTags tags={tags} /> : null}
		{score === undefined ? null : <p className="sc">{score}</p>}
	</div>
);

export type FeedFigures = {
	yards: ReactNode;
	tone?: "gain" | "loss";
	value?: { text: string; tone?: "gain" | "loss" };
};

const Figures = ({ yards, tone, value }: FeedFigures) => (
	<span className="figures">
		{yards ? <span className={clsx("yds", tone)}>{yards}</span> : null}
		{value ? <small className={value.tone}>{value.text}</small> : null}
	</span>
);

type FeedPlayProps = PlayWordsProps &
	FeedFigures & {
		side: MatchSide;
		level: FeedLevel;
		clock: ReactNode;
		icon: ReactNode;
	};

// One finished play of the feed: the down it was snapped on, what happened, what it was worth. A score also names the score after it
export const FeedPlay = ({
	side,
	level,
	clock,
	icon,
	yards,
	tone,
	value,
	...words
}: FeedPlayProps) => (
	<li className={`mc-play ${level} t${side}`}>
		<span className="mark">
			{icon}
			<time>{clock}</time>
		</span>
		<PlayWords {...words} />
		<Figures yards={yards} tone={tone} value={value} />
	</li>
);

type FeedLivePlayProps = {
	side: MatchSide;
	clock: ReactNode;
	situation?: ReactNode;
	title: ReactNode;
};

// The play being run now, marked with a pulsing dot until it resolves
export const FeedLivePlay = ({
	side,
	clock,
	situation,
	title,
}: FeedLivePlayProps) => (
	<li className={`mc-play live t${side}`}>
		<span className="mark">
			<i className="mc-live-dot" aria-hidden />
			<time>{clock}</time>
		</span>
		<PlayWords situation={situation} title={title} />
		<span className="figures" />
	</li>
);
