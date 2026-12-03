import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import { countText } from "../../../common/countText.ts";
import { getCols } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import { last } from "@fne/kernel";
import { Table, Page, Panel, TextLink, usePages, type Column } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { statusText } from "../Most/model.ts";

type RelativesView = View<"relatives">;
type Relative = RelativesView["players"][number];

const PAGE = 50;

const familyText = (p: Relative) =>
	[
		p.numFathers ? countText(p.numFathers, copy.relatives.units.father) : "",
		p.numBrothers ? countText(p.numBrothers, copy.relatives.units.brother) : "",
		p.numSons ? countText(p.numSons, copy.relatives.units.son) : "",
	]
		.filter(Boolean)
		.join(", ");

const RelativeCell = ({ p }: { p: Relative }) => (
	<PlayerCell
		pid={p.pid}
		name={fullName(p)}
		sub={[last(p.ratings)?.pos, String(p.draft.year), statusText(p)]}
	/>
);

const columns = (
	view: RelativesView,
	hasTarget: boolean,
): Column<Relative>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (p) => <RelativeCell p={p} />,
	},
	...(hasTarget
		? [
				{
					key: "relation",
					label: copy.relatives.relation,
					align: "left" as const,
					cell: (p: Relative) => p.relationText,
				},
			]
		: []),
	{
		key: "family",
		label: copy.relatives.family,
		align: "left",
		cell: (p) =>
			p.pid === view.pid ? (
				familyText(p)
			) : (
				<a href={helpers.leagueUrl(["frivolities", "relatives", p.pid])}>
					{familyText(p)}
				</a>
			),
	},
	{
		key: "best",
		label: copy.terms.bestSeason.label,
		align: "left",
		cell: (p) =>
			p.bestStats.season ? `${p.bestStats.season} ${p.bestStats.abbrev}` : "",
	},
	...view.stats.map((stat): Column<Relative> => {
		const info = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: info.title,
			tip: fill(copy.relatives.careerTip, { desc: info.desc ?? info.title }),
			...(stat === "keyStats" ? { align: "left" as const, wrap: true } : {}),
			cell: (p) => helpers.roundStat(p.careerStats[stat], stat),
		};
	}),
];

const titleOf = (target: Relative | undefined) =>
	target
		? fill(copy.relatives.familyTitle, {
				name: [target.firstName, target.lastName].filter(Boolean).join(" "),
			})
		: copy.relatives.relatives;

// Players with family in the league, or one player's whole family tree
const Relatives = (view: RelativesView) => {
	const { userTid } = useLocal(["userTid"]);
	const target =
		view.pid === undefined
			? undefined
			: view.players.find((p) => p.pid === view.pid);
	const { shown, pager } = usePages(view.players, PAGE);
	useTitleBar({
		title: target
			? `${target.firstName} ${target.lastName}'s Family`
			: copy.relatives.pageTitle,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	return (
		<Page>
			<FrivolityHeader
				title={titleOf(target)}
				actions={
					target ? (
						<TextLink href={helpers.leagueUrl(["frivolities", "relatives"])}>
							{copy.relatives.everyFamily}
						</TextLink>
					) : undefined
				}
			/>
			<Panel title={copy.terms.players.label} meta={copy.relatives.meta} flush>
				<Table
					columns={columns(view, !!target)}
					rows={shown}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.statsTids.includes(userTid)}
					empty={copy.relatives.empty}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default Relatives;
