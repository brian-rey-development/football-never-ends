import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import { last } from "@fne/kernel";
import { rangeLabel } from "@fne/football";
import type { Column } from "@fne/ui";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { peakBounds, type Death } from "./model.ts";

const peakRange = (p: Death) => {
	const bounds = peakBounds(p);
	return bounds ? rangeLabel({ lo: bounds[0], hi: bounds[1] }) : "";
};

const DeceasedCell = ({ p }: { p: Death }) => {
	const pick =
		p.draft.round > 0
			? fill(copy.league.shared.roundPickLower, {
					round: p.draft.round,
					pick: p.draft.pick,
				})
			: copy.league.shared.undraftedLower;
	return (
		<PlayerCell
			pid={p.pid}
			name={fullName(p)}
			sub={[
				last(p.ratings)?.pos,
				`${p.draft.year} ${pick}`,
				p.hof ? copy.league.shared.hallOfFame : "",
			]}
		/>
	);
};

const teamOf = (p: Death) => p.stats.at(-1)?.abbrev ?? "";

export const columns: Column<Death>[] = [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		sortValue: (p) => fullName(p),
		ascendingFirst: true,
		cell: (p) => <DeceasedCell p={p} />,
	},
	{
		key: "year",
		label: copy.tragicDeaths.columns.died,
		sortValue: (p) => p.diedYear ?? undefined,
		cell: (p) => p.diedYear,
	},
	{
		key: "age",
		...copy.terms.age,
		sortValue: (p) => p.ageAtDeath ?? undefined,
		cell: (p) => p.ageAtDeath,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		sortValue: teamOf,
		ascendingFirst: true,
		cell: teamOf,
	},
	{
		key: "peak",
		label: copy.league.shared.peak,
		tip: copy.tragicDeaths.columns.peakTip,
		sortValue: (p) => peakBounds(p)?.[0],
		cell: (p) => peakRange(p),
	},
	{
		key: "career",
		label: copy.terms.career.label,
		align: "left",
		wrap: true,
		cell: (p) => String(p.careerStats.keyStats ?? ""),
	},
	{
		key: "details",
		label: copy.tragicDeaths.columns.whatHappened,
		align: "left",
		wrap: true,
		cell: (p) => <SafeHtml dirty={p.details} />,
	},
];
