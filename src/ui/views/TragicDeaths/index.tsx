import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { last } from "@fne/kernel";
import { rangeLabel } from "@fne/football";
import { Table, Page, Panel, usePages, type Column } from "@fne/ui";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";

type DeathsView = View<"tragicDeaths">;
type Death = DeathsView["players"][number];

const PAGE = 50;

const peakRange = (p: Death) => {
	const peak = p.ratings.reduce<Death["ratings"][number] | undefined>(
		(best, row) => (best === undefined || row.ovr > best.ovr ? row : best),
		undefined,
	);
	if (peak === undefined) {
		return "";
	}
	const [lo, hi] = peak.ovrRange ?? [peak.ovr, peak.ovr];
	return rangeLabel({ lo, hi });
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

const columns: Column<Death>[] = [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (p) => <DeceasedCell p={p} />,
	},
	{
		key: "year",
		label: copy.tragicDeaths.columns.died,
		cell: (p) => p.diedYear,
	},
	{ key: "age", ...copy.terms.age, cell: (p) => p.ageAtDeath },
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (p) => p.stats.at(-1)?.abbrev ?? "",
	},
	{
		key: "peak",
		label: copy.league.shared.peak,
		tip: copy.tragicDeaths.columns.peakTip,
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

// Players who died during their careers, newest first
const TragicDeaths = (view: DeathsView) => {
	useTitleBar({
		title: copy.tragicDeaths.title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { userTid } = useLocal(["userTid"]);
	const { shown, pager } = usePages(view.players, PAGE);
	return (
		<Page>
			<FrivolityHeader title={copy.tragicDeaths.title} />
			<Panel
				title={copy.terms.players.label}
				meta={copy.league.shared.playedForYouTint}
				flush
			>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.statsTids.includes(userTid)}
					empty={copy.tragicDeaths.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default TragicDeaths;
