import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName } from "../../util/links.ts";
import { countText } from "../../../common/countText.ts";
import { getCols } from "../../util/getCols.ts";
import { last } from "@fne/kernel";
import type { Column } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { statusText } from "../Most/model.ts";
import type { Relative, RelativesView } from "./model.ts";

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

export const columns = (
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
