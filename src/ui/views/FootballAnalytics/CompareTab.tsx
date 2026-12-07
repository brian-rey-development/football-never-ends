import { type CompareTabData, MAX_COMPARED } from "@fne/football";
import { EmptyState, FilterBar, Panel, Segmented, Select } from "@fne/ui";
import { go, type CompareProps } from "./compareModel.ts";
import { ByWeek, CapChart } from "./CompareCharts.tsx";
import {
	ComparedPlayers,
	PassingSplits,
	SideBySide,
} from "./CompareTables.tsx";
import type { TabProps } from "./parts.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.compare;

const AddPlayer = ({ data, tab }: CompareProps) => {
	const options = tab.rows
		.filter((r) => !tab.selected.includes(r.pid))
		.toSorted((a, b) => a.name.localeCompare(b.name));
	return (
		<Select
			aria-label={TEXT.addPlayer}
			value=""
			disabled={tab.selected.length >= MAX_COMPARED}
			onChange={(e) =>
				go(data, tab.group, [...tab.selected, Number(e.target.value)])
			}
		>
			<option value="">{TEXT.addPlayer}</option>
			{options.map((r) => (
				<option key={r.pid} value={r.pid}>
					{fill(TEXT.playerOption, {
						name: r.name,
						pos: r.pos,
						abbrev: r.abbrev,
					})}
				</option>
			))}
		</Select>
	);
};

const Controls = ({ data, tab }: CompareProps) => (
	<FilterBar>
		<Segmented
			label={copy.footballAnalytics.positionGroup}
			items={tab.groups}
			value={tab.group}
			onChange={(group) => go(data, group, [])}
		/>
		<AddPlayer data={data} tab={tab} />
	</FilterBar>
);

const NoneChosen = () => (
	<Panel>
		<EmptyState>{TEXT.empty}</EmptyState>
	</Panel>
);

// Up to four players of one position group: their weeks on the position's defining measure, then who they are, every measure side by side, and what each costs against what he produces
export const CompareTab = ({ data, tab, frame }: TabProps<CompareTabData>) =>
	tab.selected.length === 0
		? frame({
				controls: <Controls data={data} tab={tab} />,
				chart: <NoneChosen />,
			})
		: frame({
				controls: <Controls data={data} tab={tab} />,
				chart: <ByWeek tab={tab} />,
				body: (
					<>
						<ComparedPlayers data={data} tab={tab} />
						<SideBySide tab={tab} />
						<PassingSplits tab={tab} />
						<CapChart tab={tab} />
					</>
				),
			});
