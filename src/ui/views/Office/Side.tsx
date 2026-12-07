import type { WatchedPlayer } from "@fne/football";
import type { OfficeNote } from "../../../common/officeTypes.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import {
	ClampText,
	EmptyState,
	LineList,
	Panel,
	Table,
	Text,
	TextLink,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";

const SHOWN = 6;

const useWhere = () => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (p: WatchedPlayer) => {
		if (p.status === "team") {
			return teamInfoCache[p.tid]?.abbrev;
		}
		return p.college
			? `${p.college.abbrev}, ${p.college.classLabel}`
			: copy.watchList.statusSingular[p.status];
	};
};

const useColumns = (): Column<WatchedPlayer>[] => {
	const where = useWhere();
	return [
		{
			key: "player",
			...copy.terms.player,
			align: "left",
			fill: true,
			cell: (p) => (
				<PlayerCell pid={p.pid} name={p.name} sub={[p.pos, where(p)]} />
			),
		},
		{
			key: "role",
			...copy.terms.currentRole,
			align: "left",
			cell: (p) => (
				<RoleCell
					range={p.college?.eligible === false ? undefined : p.ovr}
					starterOvr={p.starterOvr}
				/>
			),
		},
	];
};

const MoreLink = ({
	shown,
	total,
	href,
	label,
}: {
	shown: number;
	total: number;
	href: string;
	label: string;
}) =>
	total > shown ? (
		<TextLink href={href}>{fill(label, { n: total - shown })}</TextLink>
	) : null;

// Players the GM follows from any player menu, whatever team, school or market they are in
export const Watchlist = ({ watched }: { watched: WatchedPlayer[] }) => {
	const columns = useColumns();
	return (
		<Panel
			title={copy.office.watchlist.title}
			sub={fill(copy.office.watchlist.count, { n: watched.length })}
			flush={watched.length > 0}
			actions={
				<MoreLink
					shown={SHOWN}
					total={watched.length}
					href={helpers.leagueUrl(["watch_list"])}
					label={copy.office.watchlist.more}
				/>
			}
		>
			{watched.length === 0 ? (
				<EmptyState>{copy.office.watchlist.empty}</EmptyState>
			) : (
				<Table
					dense
					columns={columns}
					rows={watched.slice(0, SHOWN)}
					rowKey={(p) => p.pid}
				/>
			)}
		</Panel>
	);
};

const NoteRow = ({ note }: { note: OfficeNote }) => (
	<li>
		<a href={helpers.leagueUrl(note.link)}>{note.title}</a>
		<Text tone="sub">{note.sub}</Text>
		<ClampText>{note.note}</ClampText>
	</li>
);

// Every note the GM wrote on a player, team season, pick or game, newest first
export const Notes = ({ notes }: { notes: OfficeNote[] }) => (
	<Panel
		title={copy.office.notes.title}
		sub={fill(copy.office.notes.count, { n: notes.length })}
		actions={
			<MoreLink
				shown={SHOWN}
				total={notes.length}
				href={helpers.leagueUrl(["notes"])}
				label={copy.office.notes.more}
			/>
		}
	>
		{notes.length === 0 ? (
			<EmptyState>{copy.office.notes.empty}</EmptyState>
		) : (
			<LineList>
				{notes.slice(0, SHOWN).map((note) => (
					<NoteRow key={note.key} note={note} />
				))}
			</LineList>
		)}
	</Panel>
);
