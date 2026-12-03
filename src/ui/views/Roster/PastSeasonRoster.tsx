import { PLAYER } from "../../../common/constants.ts";
import { DataTable } from "../../components/DataTable/index.tsx";
import { MoreLinks } from "../../components/MoreLinks.tsx";
import { helpers } from "../../util/helpers.ts";
import { getCols } from "../../util/getCols.ts";
import { useLocal } from "../../util/local.ts";
import { useRosterTitleBar } from "./useRosterTitleBar.ts";
import type { View } from "@fne/contract";
import type { DataTableRow } from "../../components/DataTable/index.tsx";
import { wrappedPlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { wrappedRatingWithChange } from "../../components/RatingWithChange.tsx";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import { wrappedSafeHtml } from "../../components/SafeHtml.tsx";

type Props = View<"roster">;
type RosterPlayerRow = Props["players"][number];

const DEFAULT_SORT_COL = 1;

const getRosterCols = (stats: Props["stats"]) =>
	getCols(
		[
			"Name",
			"Pos",
			"Age",
			"Ovr",
			"Pot",
			"stat:yearsWithTeam",
			"Country",
			...stats.map((stat) => `stat:${stat}`),
			"Acquired",
		],
		{ Country: { title: "", desc: "Country" } },
	);

const countryCell = (p: RosterPlayerRow) => ({
	value: (
		<a
			href={helpers.leagueUrl([
				"frivolities",
				"most",
				"country",
				window.encodeURIComponent(helpers.getCountry(p.born.loc)),
			])}
		>
			<CountryFlag country={p.born.loc} />
		</a>
	),
	sortValue: p.born.loc,
	searchValue: p.born.loc,
});

const ratingCells = (p: RosterPlayerRow, showRatings: boolean) =>
	showRatings
		? [
				wrappedRatingWithChange(
					p.ratings.ovr,
					p.ratings.dovr,
					p.ratings.ovrRange,
				),
				wrappedRatingWithChange(
					p.ratings.pot,
					p.ratings.dpot,
					p.ratings.potRange,
				),
			]
		: [null, null];

const nameCell = (p: RosterPlayerRow, season: number) =>
	wrappedPlayerNameLabels({
		pid: p.pid,
		injury: p.injury,
		jerseyNumber: p.stats.jerseyNumber,
		season,
		skills: p.ratings.skills,
		defaultWatch: p.watch,
		firstName: p.firstName,
		firstNameShort: p.firstNameShort,
		lastName: p.lastName,
		awards: p.awards,
		neverShowCountry: true,
	});

const toRow = (
	p: RosterPlayerRow,
	nextPlayer: RosterPlayerRow | undefined,
	{ playoffs, season, stats, tid }: Props,
	showRatings: boolean,
): DataTableRow<"player"> => ({
	key: p.pid,
	metadata: { type: "player", pid: p.pid, season, playoffs },
	classNames: ({ isDragged, sortBys }) => ({
		separator:
			!isDragged &&
			(sortBys === undefined ||
				(sortBys.length === 1 && sortBys[0]![0] === DEFAULT_SORT_COL)) &&
			nextPlayer !== undefined &&
			p.ratings.pos !== nextPlayer.ratings.pos,
		"table-danger": p.hof,
		"table-info": p.tid === tid,
	}),
	data: [
		nameCell(p, season),
		p.ratings.pos,
		p.age,
		...ratingCells(p, showRatings),
		playoffs === "playoffs" ? null : p.stats.yearsWithTeam,
		countryCell(p),
		...stats.map((stat) => helpers.roundStat(p.stats[stat], stat)),
		wrappedSafeHtml(p.latestTransaction),
	],
});

// Past seasons have no roster to manage, so the table only reads
const PastSeasonRoster = (props: Props) => {
	const { players, season, tid, playoffs } = props;
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	useRosterTitleBar({ tid, season, playoffs });

	const rows = players.map((p, i) =>
		toRow(
			p,
			players[i + 1],
			props,
			!challengeNoRatings || p.tid === PLAYER.RETIRED,
		),
	);

	return (
		<>
			<MoreLinks type="team" page="roster" tid={tid} season={season} />
			<DataTable
				cols={getRosterCols(props.stats)}
				defaultSort={[DEFAULT_SORT_COL, "asc"]}
				defaultStickyCols={window.mobile ? 0 : 1}
				name="Roster"
				rows={rows}
				nonfluid
			/>
		</>
	);
};

export default PastSeasonRoster;
