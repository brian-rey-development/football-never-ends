import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { type Column, Text } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { honorsText, pickText } from "./model.ts";

type Row = DraftedPlayer;

// Wider than any real draft, so year, round and pick sort as one number
const PICKS_PER_ROUND = 100;
const PICKS_PER_YEAR = 100 * PICKS_PER_ROUND;

const useStatusText = () => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (p: Row) => {
		switch (p.status.kind) {
			case "active":
				return teamInfoCache[p.status.tid]?.abbrev;
			case "freeAgent":
				return copy.draftHistory.status.freeAgent;
			case "retired":
				return fill(copy.draftHistory.status.retired, {
					year: p.status.year,
				});
		}
	};
};

const ViaTeam = ({ p }: { p: Row }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const original = teamInfoCache[p.originalTid];
	return (
		<>
			<TeamCell tid={p.tid} name="abbrev" season={p.draftYear} />
			{p.originalTid !== p.tid && original ? (
				<Text tone="sub">
					{fill(copy.draft.via, { abbrev: original.abbrev })}
				</Text>
			) : null}
		</>
	);
};

const Career = ({ p }: { p: Row }) =>
	p.gp === 0 ? (
		<Text tone="muted">{copy.draftHistory.columns.noGames}</Text>
	) : (
		<>
			{p.keyStats || countText(p.gp, "game")}
			<Text tone="sub">
				{fill(copy.draftHistory.columns.career, {
					seasons: countText(p.seasons, "season"),
					games: p.gp,
				})}
			</Text>
		</>
	);

const slotColumns = (by: "team" | "year"): Column<Row>[] => [
	{
		key: "pick",
		...copy.terms.pick,
		align: "left",
		tip: copy.draftHistory.columns.pick.tip,
		cell: (p) =>
			by === "year" ? (
				<>
					{p.draftYear}
					<Text tone="sub">{pickText(p)}</Text>
				</>
			) : (
				pickText(p)
			),
		ascendingFirst: true,
		sortValue: (p) =>
			p.draftYear * PICKS_PER_YEAR + p.round * PICKS_PER_ROUND + p.pick,
	},
	...(by === "team"
		? [
				{
					key: "team",
					...copy.terms.team,
					align: "left" as const,
					cell: (p: Row) => <ViaTeam p={p} />,
				},
			]
		: []),
];

type StarterOvrs = Record<string, number | undefined>;

const useColumns = (
	by: "team" | "year",
	starterOvrs: StarterOvrs,
): Column<Row>[] => {
	const statusText = useStatusText();
	return [
		...slotColumns(by),
		{
			key: "player",
			...copy.terms.player,
			align: "left",
			cell: (p) => (
				<PlayerCell pid={p.pid} name={p.name} sub={[p.pos, statusText(p)]} />
			),
			ascendingFirst: true,
			sortValue: (p) => p.name,
		},
		{
			key: "age",
			...copy.terms.age,
			tip: copy.draftHistory.columns.age.tip,
			cell: (p) => p.ageAtDraft,
			ascendingFirst: true,
			sortValue: (p) => p.ageAtDraft,
		},
		{
			key: "ovr",
			...copy.terms.currentRole,
			tip: copy.draftHistory.columns.ability.tip,
			align: "left",
			cell: (p) =>
				p.ovr ? (
					<RoleCell range={p.ovr} starterOvr={starterOvrs[p.pos]} />
				) : (
					<Text tone="muted">–</Text>
				),
			sortValue: (p) => p.ovr?.est,
		},
		{
			key: "career",
			...copy.terms.career,
			align: "left",
			cell: (p) => <Career p={p} />,
			sortValue: (p) => p.gp,
		},
		{
			key: "av",
			...copy.terms.av,
			tip: copy.draftHistory.columns.av.tip,
			cell: (p) => p.av,
			sortValue: (p) => p.av,
		},
		{
			key: "honors",
			label: copy.draftHistory.columns.honors,
			align: "left",
			wrap: true,
			cell: (p) => honorsText(p.honors) || null,
		},
	];
};

// Drafted players with what became of them, sortable by any column, in draft order to start. The user's own picks are tinted when the list mixes teams
export const DraftedTable = ({
	players,
	by,
	empty,
	starterOvrs,
}: {
	players: Row[];
	by: "team" | "year";
	empty: string;
	starterOvrs: StarterOvrs;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const table = useLeagueTable({
		name: `drafted-${by}`,
		columns: useColumns(by, starterOvrs),
		rows: players,
		rowKey: (p) => p.pid,
		isSubject: by === "team" ? (p) => p.tid === userTid : undefined,
		initialSort: { key: "pick", dir: "asc" },
		empty,
		hideEmptyColumns: true,
	});
	return table.body;
};
