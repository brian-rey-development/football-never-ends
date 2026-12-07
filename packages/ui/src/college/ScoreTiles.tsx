import type { ReactNode } from "react";
import { SectionHeading } from "../layout/Panel.tsx";
import { TeamMark, type MarkTeam } from "../identity/TeamMark.tsx";
import { VisuallyHidden } from "../text/VisuallyHidden.tsx";

export type TileSide = {
	team: MarkTeam;
	name: string;
	href: string;
	record: string;
	points: number;
	rank?: { value: number; label: string };
};

export type TileBoxScore = { href: string; text: string; label: string };

const RankSlot = ({ rank }: { rank: TileSide["rank"] }) => (
	<span className="cs-rank">
		{rank === undefined ? null : (
			<>
				<span aria-hidden="true">{rank.value}</span>
				<VisuallyHidden>{rank.label}</VisuallyHidden>
			</>
		)}
	</span>
);

type RowProps = { side: TileSide; other: TileSide; ranked: boolean };

const TileRow = ({ side, other, ranked }: RowProps) => (
	<div className="cs-row" data-won={side.points > other.points}>
		<TeamMark team={side.team} size="sm" />
		<span className="cs-name">
			{ranked ? <RankSlot rank={side.rank} /> : null}
			<a className="cs-school" href={side.href}>
				{side.name}
			</a>
			<span className="cs-record">{side.record}</span>
		</span>
		<span className="cs-pts">{side.points}</span>
	</div>
);

type ScoreTileProps = {
	away: TileSide;
	home: TileSide;
	kind?: string;
	box: TileBoxScore;
};

const TileFoot = ({ kind, box }: Pick<ScoreTileProps, "kind" | "box">) => (
	<div className="cs-foot">
		<span>{kind}</span>
		<a href={box.href} aria-label={box.label}>
			{box.text}
		</a>
	</div>
);

// One game of a week as a hairline cell, the two sides over a foot with the kind of game and the box score link. The rank column appears in both rows once either side is ranked, so the names start on one line
export const ScoreTile = ({ away, home, kind, box }: ScoreTileProps) => {
	const ranked = away.rank !== undefined || home.rank !== undefined;
	return (
		<li className="cs-tile">
			<TileRow side={away} other={home} ranked={ranked} />
			<TileRow side={home} other={away} ranked={ranked} />
			<TileFoot kind={kind} box={box} />
		</li>
	);
};

// The games of one group, such as a bowl or a playoff round, as a grid of tiles under its heading. Games of the regular schedule have no heading
export const ScoreSection = ({
	heading,
	children,
}: {
	heading?: ReactNode;
	children: ReactNode;
}) => (
	<section className="cs-section">
		{heading === undefined ? null : <SectionHeading>{heading}</SectionHeading>}
		<ul className="cs-grid">{children}</ul>
	</section>
);

// The sections of a week one after another, inside the one panel that holds them
export const ScoreSections = ({ children }: { children: ReactNode }) => (
	<div className="cs-sections">{children}</div>
);
