import type { WatchedPlayer } from "@fne/football";
import type { OfficeNote } from "../../../common/officeTypes.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import {
	ClampText,
	EmptyState,
	LineList,
	LineRow,
	SheetSection,
	Text,
	TextLink,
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

const WatchRow = ({ p }: { p: WatchedPlayer }) => {
	const where = useWhere();
	return (
		<LineRow>
			<span>
				<PlayerCell pid={p.pid} name={p.name} sub={[p.pos, where(p)]} />
			</span>
			<RoleCell
				range={p.college?.eligible === false ? undefined : p.ovr}
				starterOvr={p.starterOvr}
			/>
		</LineRow>
	);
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
export const Watchlist = ({ watched }: { watched: WatchedPlayer[] }) => (
	<SheetSection title={copy.office.watchlist.title} meta={watched.length}>
		{watched.length === 0 ? (
			<EmptyState>{copy.office.watchlist.empty}</EmptyState>
		) : (
			<LineList>
				{watched.slice(0, SHOWN).map((p) => (
					<WatchRow key={p.pid} p={p} />
				))}
			</LineList>
		)}
		<MoreLink
			shown={SHOWN}
			total={watched.length}
			href={helpers.leagueUrl(["watch_list"])}
			label={copy.office.watchlist.more}
		/>
	</SheetSection>
);

const NoteRow = ({ note }: { note: OfficeNote }) => (
	<li>
		<a href={helpers.leagueUrl(note.link)}>{note.title}</a>
		<Text tone="sub">{note.sub}</Text>
		<ClampText>{note.note}</ClampText>
	</li>
);

// Every note the GM wrote on a player, team season, pick or game, newest first
export const Notes = ({ notes }: { notes: OfficeNote[] }) => (
	<SheetSection title={copy.office.notes.title} meta={notes.length}>
		{notes.length === 0 ? (
			<EmptyState>{copy.office.notes.empty}</EmptyState>
		) : (
			<LineList>
				{notes.slice(0, SHOWN).map((note) => (
					<NoteRow key={note.key} note={note} />
				))}
			</LineList>
		)}
		<MoreLink
			shown={SHOWN}
			total={notes.length}
			href={helpers.leagueUrl(["notes"])}
			label={copy.office.notes.more}
		/>
	</SheetSection>
);
