import type { ReactNode } from "react";
import { MatchHeading, TeamInk, type MatchSide } from "../match/MatchParts.tsx";
import { TeamLogoMark } from "./TeamLogoMark.tsx";

export type CompareTeam = { abbrev: string; imgURL?: string };

export type CompareRow = {
	key: string;
	label: ReactNode;
	values: readonly [string, string];
	leads?: MatchSide;
};

export type CompareGroup = {
	title: string;
	rows: readonly CompareRow[];
};

export type CompareShare = {
	title: string;
	shares: readonly [number, number];
	labels: readonly [string, string];
};

const AWAY_FIRST = [1, 0] as const;

const Head = ({ teams }: { teams: readonly [CompareTeam, CompareTeam] }) => (
	<div className="mc-cmp-head">
		{AWAY_FIRST.map((side) => (
			<span key={side} className={`t${side}`}>
				<TeamLogoMark imgURL={teams[side].imgURL} size="compare" />
				<TeamInk strong>{teams[side].abbrev}</TeamInk>
			</span>
		))}
	</div>
);

const Row = ({ row }: { row: CompareRow }) => {
	const cell = (side: MatchSide) => (
		<span className={row.leads === side ? "lead" : undefined}>
			{row.values[side]}
		</span>
	);
	return (
		<div className="mc-cmp-row">
			{cell(1)}
			<em>{row.label}</em>
			{cell(0)}
		</div>
	);
};

const Share = ({ share }: { share: CompareShare }) => (
	<div className="mc-share">
		<MatchHeading>{share.title}</MatchHeading>
		<div className="mc-share-bar">
			<i className="t1" style={{ flexGrow: share.shares[1] }} />
			<i className="t0" style={{ flexGrow: share.shares[0] }} />
		</div>
		<div className="mc-share-vals">
			<TeamInk side={1}>{share.labels[1]}</TeamInk>
			<TeamInk side={0}>{share.labels[0]}</TeamInk>
		</div>
	</div>
);

type TeamCompareProps = {
	teams: readonly [CompareTeam, CompareTeam];
	groups: readonly CompareGroup[];
	share?: CompareShare;
};

const Group = ({ group }: { group: CompareGroup }) => (
	<section>
		<MatchHeading>{group.title}</MatchHeading>
		{group.rows.map((row) => (
			<Row key={row.key} row={row} />
		))}
	</section>
);

// Both teams on one surface, the away team on the left, with a row per stat in groups and the leader of each row marked, then an optional bar of how the yards split
export const TeamCompare = ({ teams, groups, share }: TeamCompareProps) => (
	<div className="mc-cmp">
		<Head teams={teams} />
		{groups.map((group) => (
			<Group key={group.title} group={group} />
		))}
		{share ? <Share share={share} /> : null}
	</div>
);
