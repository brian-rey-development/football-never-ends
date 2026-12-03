import { knownRatingCell } from "../../../common/ratingRange.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import { getCols } from "../../util/getCols.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { View } from "@fne/contract";
import { wrappedAgeAtDeath } from "../../components/AgeAtDeath.tsx";
import {
	wrappedContractAmount,
	wrappedContractExp,
} from "../../components/contract.tsx";
import { wrappedPlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { wrappedTeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import { WatchBlock } from "../../components/WatchBlock.tsx";
import type { DataTableRow } from "../../components/DataTable/index.tsx";
import { copy, fill } from "../../copy.ts";
import Note from "../Player/Note.tsx";

type CollegePlayer = Extract<
	View<"notes">,
	{ type: "player" }
>["collegePlayers"][number];
type WatchPlayer = View<"watchList">["players"][number];
type WatchStats = View<"watchList">["stats"];
const NOTE_MAX_HEIGHT = 300;

const watchCell = (p: { pid: number; watch: number }) => ({
	value: <WatchBlock pid={p.pid} defaultWatch={p.watch} />,
	searchValue: p.watch,
	sortValue: p.watch,
});

const collegeNote = (p: CollegePlayer, editable: boolean) => ({
	value: editable ? (
		<Note note={p.note} info={{ type: "player", pid: p.pid }} />
	) : (
		<div
			className="overflow-auto small-scrollbar"
			style={{ maxHeight: NOTE_MAX_HEIGHT, whiteSpace: "pre-line" }}
		>
			{p.note}
		</div>
	),
	searchValue: p.note,
	sortValue: p.note,
});

// A plain link to his college page. The ratings and stats popover reads pro rows, and has nothing to show for him
const collegeName = (p: CollegePlayer) => ({
	value: (
		<a href={helpers.leagueUrl(["college_player", p.pid])}>
			{p.firstName} {p.lastName}
		</a>
	),
	sortValue: `${p.lastName} ${p.firstName}`,
	searchValue: `${p.firstName} ${p.lastName}`,
});

// A college player has no pro team, contract or pro stats, and his ratings are shown on his own page, as ranges
const collegeRow = (
	p: CollegePlayer,
	info: { season: number; numStats: number; editableNote: boolean },
): DataTableRow<"player"> => ({
	key: p.pid,
	metadata: {
		type: "player",
		pid: p.pid,
		season: info.season,
		playoffs: "regularSeason",
	},
	data: [
		watchCell(p),
		collegeName(p),
		p.pos,
		p.age,
		{
			value: (
				<a href={helpers.leagueUrl(["college_program", p.program.abbrev])}>
					{p.program.abbrev}
				</a>
			),
			searchValue: p.program.abbrev,
			sortValue: p.program.abbrev,
		},
		null,
		null,
		fill(copy.watchList.collegeClass, { classLabel: p.classLabel }),
		null,
		...Array.from({ length: info.numStats }, () => null),
		collegeNote(p, info.editableNote),
	],
});

const playerCols = (stats: WatchStats) =>
	getCols(
		[
			"",
			"Name",
			"Pos",
			"Age",
			"Team",
			"Ovr",
			"Pot",
			"Contract",
			"Exp",
			...stats.map((stat) => `stat:${stat}`),
			"Note",
		],
		{ Note: { width: "100%" } },
	);

const contractCells = (p: WatchPlayer, phase: Phase) => {
	if (p.tid === PLAYER.RETIRED) {
		return { contract: copy.watchList.statusSingular.retired, exp: null };
	}
	if (p.tid === PLAYER.UNDRAFTED && phase === PHASE.FANTASY_DRAFT) {
		return { contract: copy.notes.rows.fantasyProspect, exp: null };
	}
	if (p.tid === PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP) {
		const contract = fill(copy.notes.rows.draftProspect, {
			year: p.draft.year,
		});
		return { contract, exp: null };
	}
	return { contract: wrappedContractAmount(p), exp: wrappedContractExp(p) };
};

const noteCell = (p: WatchPlayer, editable: boolean) => ({
	value: editable ? (
		<Note note={p.note} info={{ type: "player", pid: p.pid }} />
	) : (
		<div
			className="overflow-auto small-scrollbar"
			style={{ maxHeight: NOTE_MAX_HEIGHT, whiteSpace: "pre-line" }}
		>
			{p.note}
		</div>
	),
	searchValue: p.note,
	sortValue: p.note,
});

const nameCell = (p: WatchPlayer) =>
	wrappedPlayerNameLabels({
		pid: p.pid,
		injury: p.injury,
		jerseyNumber: p.jerseyNumber,
		skills: p.ratings.skills,
		defaultWatch: p.watch,
		firstName: p.firstName,
		firstNameShort: p.firstNameShort,
		lastName: p.lastName,
	});

type PlayerRowInfo = Pick<
	View<"watchList">,
	"playoffs" | "statType" | "stats"
> & {
	challengeNoRatings: boolean;
	currentSeason: number;
	editableNote: boolean;
	phase: Phase;
};

const playerData = (p: WatchPlayer, info: PlayerRowInfo) => {
	const { contract, exp } = contractCells(p, info.phase);
	const showRatings = !info.challengeNoRatings || p.tid === PLAYER.RETIRED;
	return [
		watchCell(p),
		nameCell(p),
		p.ratings.pos,
		wrappedAgeAtDeath(p.age, p.ageAtDeath),
		wrappedTeamAbbrevLink({ tid: p.tid, abbrev: p.abbrev }),
		showRatings ? p.ratings.ovr : null,
		showRatings ? knownRatingCell(p.ratings.pot) : null,
		contract,
		exp,
		...info.stats.map((stat) =>
			helpers.roundStat(p.stats[stat], stat, info.statType === "totals"),
		),
		noteCell(p, info.editableNote),
	];
};

const playerRow = (
	p: WatchPlayer,
	info: PlayerRowInfo,
): DataTableRow<"player"> => ({
	key: p.pid,
	metadata: {
		type: "player",
		pid: p.pid,
		season: info.currentSeason,
		playoffs: info.playoffs,
	},
	data: playerData(p, info),
});

export const getWatchListColsAndRows = ({
	collegePlayers = [],
	...info
}: PlayerRowInfo & {
	collegePlayers?: CollegePlayer[];
	players: WatchPlayer[];
}) => {
	const { players, ...rowInfo } = info;
	const collegeInfo = {
		season: info.currentSeason,
		numStats: info.stats.length,
		editableNote: info.editableNote,
	};
	return {
		cols: playerCols(info.stats),
		rows: [
			...players.map((p) => playerRow(p, rowInfo)),
			...collegePlayers.map((p) => collegeRow(p, collegeInfo)),
		],
	};
};
