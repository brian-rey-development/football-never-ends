import { rangeFromTuple } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, navigateLeague, teamUrl } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { ExplorerLayout, FilterBar, Panel, type Column } from "@fne/ui";
import { Height } from "../../components/Height.tsx";
import { Weight } from "../../components/Weight.tsx";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { useLocal } from "../../util/local.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";

type BiosView = View<"playerBios">;
type Bio = BiosView["players"][number];

const TEAM_CHOICES = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.terms.watchlist.label },
	{ value: "playoffs" as const, label: copy.playerBios.playoffTeams },
];

const DRAFT_YEAR_STEP = 10_000;
const DRAFT_ROUND_STEP = 100;
const AVERAGE_DECIMALS = 1;

const goTo = (slug: string, season: number) =>
	navigateLeague(["player_bios", slug, season]);

// Newest class first when sorted high to low, and undrafted players have no slot to sort by
const draftOrder = (p: Bio) =>
	p.draft.round > 0
		? p.draft.year * DRAFT_YEAR_STEP +
			p.draft.round * DRAFT_ROUND_STEP +
			p.draft.pick
		: undefined;

const draftText = (p: Bio) =>
	p.draft.round > 0
		? fill(copy.playerBios.drafted, {
				year: p.draft.year,
				round: p.draft.round,
				pick: p.draft.pick,
			})
		: fill(copy.playerBios.undrafted, { year: p.draft.year });

const identityColumns = (season: number): Column<Bio>[] => [
	{
		key: "name",
		label: copy.terms.player.label,
		align: "left",
		sortValue: (p) => p.lastName,
		ascendingFirst: true,
		cell: (p) => (
			<PlayerCell
				pid={p.pid}
				name={fullName(p)}
				sub={[
					p.ratings.pos,
					p.stats.jerseyNumber ? `#${p.stats.jerseyNumber}` : "",
				]}
			/>
		),
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (p) =>
			p.stats.abbrev ? (
				<a href={teamUrl("roster", p.stats.tid, season)}>{p.stats.abbrev}</a>
			) : (
				""
			),
	},
];

const bioColumns: Column<Bio>[] = [
	{
		key: "age",
		label: copy.terms.age.label,
		sortValue: (p) => p.age,
		ascendingFirst: true,
		cell: (p) => p.age,
	},
	{
		key: "hgt",
		label: copy.playerBios.columns.height,
		sortValue: (p) => p.hgt,
		cell: (p) => <Height inches={p.hgt} />,
	},
	{
		key: "weight",
		label: copy.playerBios.columns.weight,
		sortValue: (p) => p.weight,
		cell: (p) => <Weight pounds={p.weight} />,
	},
	{
		key: "college",
		label: copy.playerBios.columns.college,
		align: "left",
		cell: (p) => p.college || copy.players.shared.none,
	},
	{
		key: "born",
		label: copy.playerBios.columns.from,
		align: "left",
		cell: (p) => p.born.loc,
	},
];

const careerColumns: Column<Bio>[] = [
	{
		key: "draft",
		label: copy.terms.drafted.label,
		align: "left",
		sortValue: draftOrder,
		cell: draftText,
	},
	{
		key: "exp",
		label: copy.players.shared.experience,
		tip: copy.playerBios.columns.experienceTip,
		sortValue: (p) => p.experience,
		cell: (p) => p.experience,
	},
	{
		key: "contract",
		label: copy.terms.contract.label,
		sortValue: (p) => (p.contract.amount > 0 ? p.contract.amount : undefined),
		cell: (p) =>
			p.contract.amount > 0
				? fill(copy.playerBios.columns.contract, {
						amount: money(p.contract.amount),
						exp: p.contract.exp,
					})
				: "",
	},
];

type StarterOvrs = BiosView["starterOvrs"];

const ratingColumns = (starterOvrs: StarterOvrs): Column<Bio>[] => [
	{
		key: "ovr",
		label: copy.terms.currentRole.label,
		tip: copy.players.shared.abilityTip,
		sortValue: (p) => p.ratings.ovr,
		cell: (p) => (
			<RoleCell
				range={rangeFromTuple(p.ratings.ovr, p.ratings.ovrRange)}
				starterOvr={starterOvrs[p.ratings.pos]}
			/>
		),
	},
	{
		key: "pot",
		label: copy.terms.potentialRole.label,
		tip: copy.players.shared.potentialTip,
		sortValue: (p) => p.ratings.pot,
		cell: (p) => (
			<RoleCell
				range={rangeFromTuple(p.ratings.pot, p.ratings.potRange)}
				starterOvr={starterOvrs[p.ratings.pos]}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
	},
];

const columns = (view: BiosView, showRatings: boolean): Column<Bio>[] => [
	...identityColumns(view.season),
	...bioColumns,
	...careerColumns,
	...(showRatings ? ratingColumns(view.starterOvrs) : []),
];

const averageOf = (col: Column<Bio>, mean: number) => {
	if (col.key === "contract") {
		return money(mean);
	}
	return col.key === "age" || col.key === "exp"
		? mean.toFixed(AVERAGE_DECIMALS)
		: "";
};

// Who every player is: where he is from, how he got here and what he is paid
const PlayerBios = (view: BiosView) => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const search = useNameSearch(
		view.players,
		fullName,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "player-bios",
		columns: withLeagueAverage(
			columns(view, !challengeNoRatings),
			view.players,
			averageOf,
		),
		rows: search.rows,
		rowKey: (p) => p.pid,
		isSubject: (p) => p.stats.tid === userTid,
		initialSort: { key: "name", dir: "asc" },
		resetKey: search.query,
		configurable: true,
		empty: EMPTY.players,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.playerBios.title,
				context: fill(copy.players.shared.seasonContext, {
					season: view.season,
				}),
				actions: (
					<>
						<TeamSelect
							value={view.team}
							extra={TEAM_CHOICES}
							onChange={(_, slug) => goTo(slug, view.season)}
						/>
						<SeasonSelect
							value={view.season}
							onChange={(season) => goTo(String(view.team), season)}
						/>
					</>
				),
			}}
			filters={<FilterBar search={search.search}>{table.control}</FilterBar>}
		>
			<Panel
				title={copy.terms.players.label}
				sub={fill(copy.leagueTable.playerCount, { count: search.rows.length })}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default PlayerBios;
