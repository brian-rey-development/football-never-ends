import { rangeFromTuple } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { countText } from "../../../common/countText.ts";
import { fullName, navigateLeague, teamUrl } from "../../util/links.ts";
import type { View } from "@fne/contract";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	usePages,
	useColumnSort,
	type Column,
} from "@fne/ui";
import { Height } from "../../components/Height.tsx";
import { Weight } from "../../components/Weight.tsx";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { useLocal } from "../../util/local.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import { money } from "../../components/domain/money.ts";

type BiosView = View<"playerBios">;
type Bio = BiosView["players"][number];

const PAGE = 50;
const TEAM_CHOICES = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.terms.watchlist.label },
	{ value: "playoffs" as const, label: copy.playerBios.playoffTeams },
];

const goTo = (slug: string, season: number) =>
	navigateLeague(["player_bios", slug, season]);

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
		sortValue: (p) => p.contract.amount,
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

const INITIAL_SORT = { key: "name", dir: "asc" } as const;

// Who every player is: where he is from, how he got here and what he is paid
const PlayerBios = (view: BiosView) => {
	useTitleBar({
		title: copy.playerBios.pageTitle,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{
					key: "team",
					options: {
						type: "teams",
						all: true,
						remainingPlayoffTeams: true,
						watch: true,
					},
					value: view.team,
				},
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "playerBios",
		},
		hideBar: true,
	});
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const cols = columns(view, !challengeNoRatings);
	const { sort, rows } = useColumnSort(view.players, cols, INITIAL_SORT);
	const { shown, pager } = usePages(rows, PAGE);
	return (
		<Page>
			<EntityHeader
				context={fill(copy.players.shared.seasonContext, {
					season: view.season,
				})}
				title={copy.playerBios.title}
				actions={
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
				}
			/>
			<Panel
				title={copy.terms.players.label}
				meta={countText(view.players.length, copy.players.shared.units.player)}
				flush
			>
				<Table
					columns={cols}
					rows={shown}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.stats.tid === userTid}
					sort={sort}
					dense
					empty={EMPTY.players}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default PlayerBios;
