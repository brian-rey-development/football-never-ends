import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { last } from "@fne/kernel";
import { Table, Page, Panel, usePages, type Column, Text } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { ClassValueChart } from "./ClassValueChart.tsx";
import { statusText } from "../Most/model.ts";

type ClassesView = View<"frivolitiesDraftClasses">;
type DraftClass = ClassesView["draftClasses"][number] & { rank: number };

const BestCell = ({ c }: { c: DraftClass }) => {
	const p = c.bestPlayer;
	const pick =
		p.draft.round > 0
			? fill(copy.league.shared.roundPickLower, {
					round: p.draft.round,
					pick: p.draft.pick,
				})
			: copy.league.shared.undraftedLower;
	return (
		<>
			<a href={helpers.leagueUrl(["player", p.pid])}>
				{p.firstName} {p.lastName}
			</a>
			<Text tone="sub">
				{[
					last(p.ratings)?.pos,
					pick,
					statusText({ hof: false, retiredYear: p.retiredYear }),
				].join(", ")}
			</Text>
		</>
	);
};

const columns: Column<DraftClass>[] = [
	{ key: "rank", label: copy.league.shared.rank, cell: (c) => c.rank },
	{
		key: "season",
		label: copy.frivolitiesDraftClasses.columns.class,
		align: "left",
		cell: (c) => (
			<a href={helpers.leagueUrl(["draft_history", c.season])}>{c.season}</a>
		),
	},
	{
		key: "av",
		label: copy.terms.av.label,
		tip: copy.frivolitiesDraftClasses.columns.avTip,
		cell: (c) => <strong>{helpers.roundStat(c.value, "av", true)}</strong>,
	},
	{
		key: "active",
		label: copy.league.shared.active,
		cell: (c) => c.numActive,
	},
	{
		key: "pb",
		label: copy.frivolitiesDraftClasses.columns.proBowls,
		cell: (c) => c.numAS,
	},
	{ key: "mvp", label: copy.league.shared.mvps, cell: (c) => c.numMVP },
	{ key: "hof", label: copy.league.shared.hallOfFame, cell: (c) => c.numHOF },
	{
		key: "best",
		label: copy.frivolitiesDraftClasses.columns.bestPlayer,
		align: "left",
		cell: (c) => <BestCell c={c} />,
	},
];

const PAGE_SIZE = 25;

// Every draft class ranked by what its players produced over their careers
const FrivolitiesDraftClasses = (view: ClassesView) => {
	useTitleBar({
		title: copy.frivolitiesDraftClasses.title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { userTid } = useLocal(["userTid"]);
	const ranked = view.draftClasses.map((c, i) => ({ ...c, rank: i + 1 }));
	const { shown, pager } = usePages(ranked, PAGE_SIZE);
	return (
		<Page>
			<FrivolityHeader title={copy.frivolitiesDraftClasses.title} />
			<ClassValueChart classes={view.draftClasses} />
			<Panel
				title={copy.frivolitiesDraftClasses.panelTitle}
				meta={copy.frivolitiesDraftClasses.panelMeta}
				flush
			>
				<Table
					columns={columns}
					rows={shown}
					rowKey={(c) => c.season}
					isSubject={(c) => c.bestPlayer.statsTids.includes(userTid)}
					empty={copy.frivolitiesDraftClasses.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default FrivolitiesDraftClasses;
