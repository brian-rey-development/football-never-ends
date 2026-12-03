import { medianOr } from "@fne/kernel";
import type { View } from "@fne/contract";
import { Key, KeyItem, Panel } from "@fne/ui";
import { Columns } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

const HEIGHT = 240;
const MIN_CLASSES = 2;

type ClassesView = View<"frivolitiesDraftClasses">;

const valueText = (value: number) => helpers.roundStat(value, "av", true);

// Every draft class's total career AV in draft order, against the median class
export const ClassValueChart = ({
	classes,
}: {
	classes: ClassesView["draftClasses"];
}) => {
	if (classes.length < MIN_CLASSES) {
		return null;
	}
	const ordered = classes.toSorted((a, b) => a.season - b.season);
	return (
		<Panel
			title={copy.frivolitiesDraftClasses.chart.title}
			actions={
				<Key>
					<KeyItem kind="square" color="var(--accent)">
						{copy.frivolitiesDraftClasses.chart.aboveMedian}
					</KeyItem>
					<KeyItem kind="square">
						{copy.frivolitiesDraftClasses.chart.belowMedian}
					</KeyItem>
					<KeyItem kind="dashed">
						{copy.frivolitiesDraftClasses.chart.median}
					</KeyItem>
				</Key>
			}
		>
			<Columns
				columns={ordered.map((c) => ({
					id: c.season,
					label: String(c.season),
					value: c.value,
					tip: (
						<>
							<b>{c.season}</b>
							{copy.terms.av.label} {valueText(c.value)}
						</>
					),
				}))}
				reference={medianOr(
					ordered.map((c) => c.value),
					0,
				)}
				yLabel={copy.frivolitiesDraftClasses.chart.yLabel}
				axisLabel={copy.frivolitiesDraftClasses.columns.class}
				format={(v) => helpers.numberWithCommas(Math.round(v))}
				height={HEIGHT}
				label={copy.frivolitiesDraftClasses.chart.aria}
			/>
		</Panel>
	);
};
