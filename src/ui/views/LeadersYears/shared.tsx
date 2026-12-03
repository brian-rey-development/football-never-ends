import { copy } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { getCol } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import { Segmented, Select, Text } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { SEASON_TYPES } from "../PlayerStats/model.ts";

type SeasonType = View<"leadersYears">["playoffs"];

type StatView = {
	stat: string;
	stats: string[];
	statType: string;
	playoffs: SeasonType;
};

type LeaderLike = {
	pid: number;
	firstName: string;
	lastName: string;
	stat: number;
	hof?: boolean;
};

export const statName = (stat: string) => {
	const col = getCol(`stat:${stat}`);
	return col.desc ?? col.title;
};

const optionLabel = (stat: string) => {
	const col = getCol(`stat:${stat}`);
	return col.desc ? `${col.desc} (${col.title})` : col.title;
};

// A player, his value underneath, bold when he is the one the row is about
export const LeaderCell = ({
	p,
	stat,
	strong,
	note,
}: {
	p: LeaderLike | undefined;
	stat: string;
	strong?: boolean;
	note?: string;
}) => {
	if (!p) {
		return null;
	}
	const name = (
		<a href={helpers.leagueUrl(["player", p.pid])}>
			{p.firstName} {p.lastName}
		</a>
	);
	const sub = [
		helpers.roundStat(p.stat, stat, true),
		note,
		p.hof ? copy.league.shared.hallOfFame : "",
	];
	return (
		<>
			{strong ? <strong>{name}</strong> : name}
			<Text tone="sub">{sub.filter(Boolean).join(", ")}</Text>
		</>
	);
};

// The stat picker and season type every leaders-by-season page shares
export const StatControls = ({
	view,
	route,
}: {
	view: StatView;
	route: "leaders_years" | "leaders_progressive";
}) => {
	const goTo = (stat: string, playoffs: SeasonType) =>
		navigateLeague([route, stat, view.statType, playoffs]);
	return (
		<>
			<Segmented
				label={copy.terms.games.label}
				items={SEASON_TYPES}
				value={view.playoffs}
				onChange={(playoffs) => goTo(view.stat, playoffs)}
			/>
			<Select
				aria-label={copy.leadersYears.statControl}
				value={view.stat}
				onChange={(event) => goTo(event.currentTarget.value, view.playoffs)}
			>
				{view.stats.map((stat) => (
					<option key={stat} value={stat}>
						{optionLabel(stat)}
					</option>
				))}
			</Select>
		</>
	);
};
