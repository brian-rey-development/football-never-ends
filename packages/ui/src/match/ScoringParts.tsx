import type { ReactNode } from "react";
import {
	MatchHeading,
	MatchNone,
	TeamInk,
	type MatchSide,
} from "./MatchParts.tsx";

const ScoreNumber = ({
	ink,
	children,
}: {
	ink: boolean;
	children: ReactNode;
}) => (ink ? <TeamInk strong>{children}</TeamInk> : <b>{children}</b>);

// The list of scoring plays under its heading, or the line that says nothing has scored when empty is given
export const ScoringList = ({
	title,
	empty,
	children,
}: {
	title: ReactNode;
	empty?: ReactNode;
	children?: ReactNode;
}) => (
	<section className="mc-scoring">
		<MatchHeading>{title}</MatchHeading>
		{empty === undefined ? <ol>{children}</ol> : <MatchNone>{empty}</MatchNone>}
	</section>
);

type ScoreCellProps = { side: MatchSide; away: ReactNode; home: ReactNode };

const ScoreCell = ({ side, away, home }: ScoreCellProps) => (
	<span className="score">
		<ScoreNumber ink={side === 1}>{away}</ScoreNumber>
		{"–"}
		<ScoreNumber ink={side === 0}>{home}</ScoreNumber>
	</span>
);

type ScoringRowProps = {
	side: MatchSide;
	period: ReactNode;
	logo?: string;
	title: ReactNode;
	extra?: ReactNode;
	away: ReactNode;
	home: ReactNode;
};

// One scoring play with its period, the scoring team's logo, what happened, the try that followed, and the score after it with the scorer's number in team ink
export const ScoringRow = ({
	side,
	period,
	logo,
	title,
	extra,
	away,
	home,
}: ScoringRowProps) => (
	<li className={`t${side}`}>
		<span className="q">{period}</span>
		{logo ? <img src={logo} alt="" /> : <span />}
		<span className="what">
			<b>{title}</b>
			{extra ? <small>{extra}</small> : null}
		</span>
		<ScoreCell side={side} away={away} home={home} />
	</li>
);
