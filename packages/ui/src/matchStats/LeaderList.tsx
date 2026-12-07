import type { ReactNode } from "react";
import {
	MatchHeading,
	MatchNone,
	TeamInk,
	type MatchSide,
} from "../match/MatchParts.tsx";

export type LeaderEntry = {
	key: number;
	side: MatchSide;
	avatar: ReactNode;
	href: string;
	name: string;
	abbrev: string;
	pos: string;
	detail: string;
	value: number;
	unit: string;
};

// The round slot that holds a player's portrait, empty until the picture loads so names do not shift
export const PlayerAvatar = ({ children }: { children?: ReactNode }) => (
	<span className="mc-avatar" aria-hidden>
		{children}
	</span>
);

// The groups of game leaders, one block per stat category
export const LeaderList = ({ children }: { children: ReactNode }) => (
	<div className="mc-leaders">{children}</div>
);

const Entry = ({ entry }: { entry: LeaderEntry }) => (
	<li className={`t${entry.side}`}>
		{entry.avatar}
		<span className="who">
			<a href={entry.href}>{entry.name}</a>
			<small>
				<TeamInk strong>{entry.abbrev}</TeamInk> {entry.pos} · {entry.detail}
			</small>
		</span>
		<span className="yds">
			<b>{entry.value}</b>
			<small>{entry.unit}</small>
		</span>
	</li>
);

type LeaderGroupProps = {
	title: string;
	none: string;
	entries: readonly LeaderEntry[];
};

// One category's best player of each team, or a line saying the game has none yet
export const LeaderGroup = ({ title, none, entries }: LeaderGroupProps) => (
	<section>
		<MatchHeading>{title}</MatchHeading>
		{entries.length === 0 ? (
			<MatchNone>{none}</MatchNone>
		) : (
			<ul>
				{entries.map((entry) => (
					<Entry key={entry.key} entry={entry} />
				))}
			</ul>
		)}
	</section>
);
