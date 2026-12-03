import clsx from "clsx";
import type { ReactNode } from "react";
import { fill, uiStrings } from "../host.ts";
import { SplitBar, type BarTone } from "../data/Bars.tsx";
import { SectionHeading } from "../layout/Panel.tsx";
import { boardLabel, type BoardSide } from "./Scoreboard.tsx";
import { TeamMark } from "./TeamMark.tsx";

export type PregameSide = BoardSide;

export type PregameLine = {
	key: string;
	label: string;
	away: ReactNode;
	home: ReactNode;
	better?: "away" | "home";
};

export type PregameInjury = {
	key: string | number;
	name: string;
	pos: string;
	side: "away" | "home";
	// Games the player will miss, when the source knows it
	games?: number;
	href?: string;
	// The player's picture, drawn by the caller so the pattern does not depend on how faces are made
	face?: ReactNode;
};

type ChanceSide = { value: number; text: string; tone: BarTone };

export type PregameChance = {
	away: ChanceSide;
	home: ChanceSide;
	label: ReactNode;
	favorite?: string;
};

const fullName = (team: BoardSide) => `${team.region} ${team.name}`.trim();

const TeamName = ({ team }: { team: PregameSide }) =>
	team.href ? (
		<a className="ds-ink-link" href={team.href}>
			{fullName(team)}
		</a>
	) : (
		fullName(team)
	);

const PregameTeam = ({
	team,
	side,
}: {
	team: PregameSide;
	side: "away" | "home";
}) => (
	<div
		className={clsx("ds-pregame-team", side === "home" && "ds-pregame-home")}
	>
		<TeamMark team={team} size="lg" />
		<span className="ds-pregame-name">
			<TeamName team={team} />
		</span>
		{team.record ? (
			<span className="ds-pregame-record">{team.record}</span>
		) : null}
	</div>
);

const PregameCenter = ({ week, venue }: { week: string; venue?: string }) => (
	<div className="ds-pregame-center">
		<span className="ds-pregame-week">{week}</span>
		<span className="ds-pregame-at">{uiStrings().pregame.at}</span>
		{venue ? <span className="ds-pregame-venue">{venue}</span> : null}
	</div>
);

const PregameOdds = ({ chance }: { chance: PregameChance }) => (
	<div className="ds-pregame-odds">
		<div className="ds-pregame-odds-head">
			<span className="ds-pregame-chance">{chance.away.text}</span>
			<span className="ds-pregame-label">{chance.label}</span>
			<span className="ds-pregame-chance">{chance.home.text}</span>
		</div>
		<SplitBar
			segments={[
				{ ...chance.away, label: chance.away.text },
				{ ...chance.home, label: chance.home.text },
			]}
		/>
		{chance.favorite ? (
			<span className="ds-pregame-favorite">{chance.favorite}</span>
		) : null}
	</div>
);

const betterClass = (line: PregameLine, side: "away" | "home") =>
	line.better === side ? "ds-pregame-better" : undefined;

const PregameLines = ({ lines }: { lines: PregameLine[] }) => (
	<div className="ds-pregame-part">
		<SectionHeading>{uiStrings().pregame.comparison}</SectionHeading>
		<dl className="ds-pregame-lines">
			{lines.map((line) => (
				<div key={line.key}>
					<dd className={betterClass(line, "away")}>{line.away}</dd>
					<dt>{line.label}</dt>
					<dd className={betterClass(line, "home")}>{line.home}</dd>
				</div>
			))}
		</dl>
	</div>
);

const InjuryName = ({ injury }: { injury: PregameInjury }) =>
	injury.href ? (
		<a className="ds-ink-link" href={injury.href}>
			{injury.name}
		</a>
	) : (
		injury.name
	);

const outText = (games: number | undefined) => {
	if (games === undefined) {
		return uiStrings().pregame.out;
	}
	return games === 1
		? uiStrings().pregame.outOne
		: fill(uiStrings().pregame.outMany, { n: games });
};

const InjuryRow = ({ injury }: { injury: PregameInjury }) => (
	<li className="ds-pregame-injury">
		{injury.face ? <span className="ds-avatar">{injury.face}</span> : null}
		<span className="ds-pregame-injury-id">
			<span className="ds-pregame-injury-name">
				<InjuryName injury={injury} />
				<span className="ds-pregame-injury-pos">{injury.pos}</span>
			</span>
			<span className="ds-pregame-out">{outText(injury.games)}</span>
		</span>
	</li>
);

type InjuryColumnProps = {
	team: PregameSide;
	injuries: PregameInjury[];
};

const InjuryColumn = ({ team, injuries }: InjuryColumnProps) => (
	<div className="ds-pregame-injury-team">
		<span className="ds-pregame-injury-head">
			<TeamMark team={team} size="sm" />
			{fullName(team)}
		</span>
		{injuries.length === 0 ? (
			<span className="ds-pregame-none">{uiStrings().pregame.none}</span>
		) : (
			<ul>
				{injuries.map((injury) => (
					<InjuryRow key={injury.key} injury={injury} />
				))}
			</ul>
		)}
	</div>
);

type PregameInjuriesProps = {
	away: PregameSide;
	home: PregameSide;
	injuries: PregameInjury[];
};

// Each team's injuries under its own mark, away on the left as in the board above
const PregameInjuries = ({ away, home, injuries }: PregameInjuriesProps) => (
	<div className="ds-pregame-part">
		<SectionHeading>{uiStrings().pregame.injuries}</SectionHeading>
		<div className="ds-pregame-injury-grid">
			<InjuryColumn
				team={away}
				injuries={injuries.filter((injury) => injury.side === "away")}
			/>
			<InjuryColumn
				team={home}
				injuries={injuries.filter((injury) => injury.side === "home")}
			/>
		</div>
	</div>
);

type PregameProps = {
	away: PregameSide;
	home: PregameSide;
	week: string;
	venue?: string;
	chance?: PregameChance;
	lines: PregameLine[];
	injuries?: PregameInjury[];
};

// A game not yet played, set up like a broadcast. Away is on the left and home on the right with the week between them, the win probability spans both sides under them, then the two teams are compared line by line and the injury report closes it, each team under its own mark. Each part is separated by space or a hairline, never boxed. A full-width panel sets the comparison and the injury report side by side, and the board only stacks below a phone's width
export const Pregame = ({
	away,
	home,
	week,
	venue,
	chance,
	lines,
	injuries = [],
}: PregameProps) => (
	<div className="ds-pregame" aria-label={boardLabel(away, home)}>
		<div className="ds-pregame-body">
			<div className="ds-pregame-teams">
				<PregameTeam team={away} side="away" />
				<PregameCenter week={week} venue={venue} />
				<PregameTeam team={home} side="home" />
			</div>
			{chance ? <PregameOdds chance={chance} /> : null}
			{lines.length > 0 ? <PregameLines lines={lines} /> : null}
			{injuries.length > 0 ? (
				<PregameInjuries away={away} home={home} injuries={injuries} />
			) : null}
		</div>
	</div>
);
