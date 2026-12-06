import { helpers } from "../../util/helpers.ts";
import { getCols } from "../../util/getCols.ts";
import { draftPicksCols } from "./notesCols.ts";
import type { View } from "@fne/contract";
import { orderBy } from "../../../common/utils.ts";
import { wrappedNote } from "../Player/Note.tsx";
import { wrappedTeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import type { ReactNode } from "react";
import { Text } from "@fne/ui";
import { copy } from "../../copy.ts";

type Primitive = string | number | boolean | null | undefined;

type SortSearch = string | number | undefined;

type NotesCell =
	| Primitive
	| { value: Primitive; searchValue?: SortSearch; sortValue?: SortSearch }
	| { value: ReactNode; searchValue: SortSearch; sortValue: SortSearch };

type NotesRow = { key: number; data: NotesCell[] };

const processRows = ({
	challengeNoRatings,
	draftPicks,
	outgoing,
}: Pick<View<"draftPicks">, "draftPicks"> & {
	challengeNoRatings: boolean;
	outgoing: boolean;
}) => {
	const rows: NotesRow[] = orderBy(
		draftPicks,
		[
			"season",
			"round",
			(dp) => (dp.pick > 0 ? dp.pick : (dp.projectedPick ?? 0)),
			"powerRanking",
		],
		["asc", "asc", "asc", "asc"],
	).map((dp) => {
		return {
			key: dp.dpid,
			data: [
				dp.season === "fantasy"
					? {
							value: "Fantasy",
							sortValue: -Infinity,
						}
					: dp.season === "expansion"
						? {
								value: "Expansion",
								sortValue: -Infinity,
							}
						: dp.season,
				dp.round,
				dp.pick > 0
					? dp.pick
					: dp.projectedPick !== undefined
						? {
								value: <Text tone="muted">{dp.projectedPick}</Text>,
								searchValue: dp.projectedPick,
								sortValue: dp.projectedPick,
							}
						: null,
				dp.originalTid !== dp.tid
					? outgoing
						? wrappedTeamAbbrevLink({ tid: dp.tid, abbrev: dp.abbrev })
						: wrappedTeamAbbrevLink({
								tid: dp.originalTid,
								abbrev: dp.originalAbbrev,
							})
					: null,
				dp.powerRanking,
				!challengeNoRatings ? dp.ovr : null,
				helpers.formatRecord(dp.record),
				dp.avgAge?.toFixed(1),
				dp.trades
					? {
							value: (
								<>
									{dp.originalAbbrev}
									{dp.trades.map((info) => {
										return (
											<>
												{" "}
												→{" "}
												<a
													href={helpers.leagueUrl(["trade_summary", info.eid])}
												>
													{info.abbrev}
												</a>
											</>
										);
									})}
								</>
							),
							searchValue: `${dp.originalAbbrev}${dp.trades.map((info) => ` → ${info.abbrev}`).join("")}`,
							sortValue: dp.trades.length,
						}
					: null,
				wrappedNote({
					note: dp.note,
					info: {
						type: "draftPick",
						dpid: dp.dpid,
					},
					infoLink: true,
				}),
			],
		};
	});

	return rows;
};

export const getDraftPicksColsAndRows = ({
	challengeNoRatings,
	draftPicks,
	draftPicksOutgoing,
}: Pick<View<"draftPicks">, "draftPicks" | "draftPicksOutgoing"> & {
	challengeNoRatings: boolean;
}) => {
	const cols = getCols(
		[
			"Year",
			"Draft Round",
			"Draft Pick",
			"Team",
			"Power Ranking",
			"Ovr",
			"Record",
			"AvgAge",
			"Trades",
			"Note",
		],
		{
			"Draft Round": {
				title: copy.draftPicks.columns.round,
			},
			"Draft Pick": {
				title: copy.draftPicks.columns.pick,
			},
			AvgAge: {
				title: copy.draftPicks.columns.avgAge,
			},
			Ovr: {
				title: copy.draftPicks.columns.teamOvr,
			},
			Note: {
				classNames: "w-100",
			},
		},
		draftPicksCols,
	);

	const rows = processRows({
		challengeNoRatings,
		draftPicks,
		outgoing: false,
	});

	const rowsOutgoing = processRows({
		challengeNoRatings,
		draftPicks: draftPicksOutgoing,
		outgoing: true,
	});

	return {
		cols,
		rows,
		rowsOutgoing,
	};
};
