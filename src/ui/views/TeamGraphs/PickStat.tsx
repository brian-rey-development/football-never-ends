import type { DropdownOption } from "../../../common/dropdownTypes.ts";
import useDropdownOptions, {
	dropdownOptions,
} from "../../hooks/useDropdownOptions.tsx";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	AxisRow,
	OptionSelect,
	StatSelect,
	type Axis,
} from "../PlayerGraphs/AxisRow.tsx";
import { statChoices } from "./model.ts";
import type { TeamAxis } from "./useTeamGraphsState.ts";

const NO_PLAYOFF_VERSION = new Set(["standings", "finances", "powerRankings"]);

const withStatsSuffix = (option: DropdownOption): DropdownOption => ({
	...option,
	label:
		typeof option.label === "string"
			? fill(copy.teamGraphs.statsOf, { name: option.label })
			: option.label.map((row) => ({
					...row,
					text: fill(copy.teamGraphs.statsOf, { name: row.text }),
				})),
});

const statTypesOf = () => [
	// Keep in sync with statTypes in teamGraphs.ts
	...dropdownOptions.teamOpponentAdvanced.map(withStatsSuffix),
	{ key: "standings", label: copy.teamGraphs.standings },
	{ key: "powerRankings", label: copy.teamGraphs.powerRankings },
	{ key: "finances", label: copy.teamGraphs.finances },
];

export const PickStat = ({
	axis,
	state,
	stats,
	seasons,
	change,
}: {
	axis: Axis;
	state: TeamAxis;
	stats: string[];
	seasons: [number, number];
	change: (axis: Axis, patch: Partial<TeamAxis>) => Promise<void>;
}) => {
	const seasonOptions = useDropdownOptions({ type: "seasons" });
	const playoffs = dropdownOptions.playoffs.filter(
		(x) => x.key === "regularSeason" || !NO_PLAYOFF_VERSION.has(state.statType),
	);
	const draw = async (prev?: { statType: string; stat: string }) => {
		const { stat, statType } = await toWorker("main", "getTeamGraphStat", {
			prev,
			seasons,
		});
		await change(axis, { stat, statType });
	};
	return (
		<AxisRow axis={axis} onRandom={() => draw()}>
			<OptionSelect
				label={copy.terms.season.label}
				value={state.season}
				options={seasonOptions}
				onChange={(value) => change(axis, { season: Number.parseInt(value) })}
			/>
			<OptionSelect
				label={copy.terms.statCategory.label}
				value={state.statType}
				options={statTypesOf()}
				onChange={(statType) => draw({ statType, stat: state.stat })}
			/>
			<StatSelect
				value={state.stat}
				choices={statChoices(stats, state.statType)}
				onChange={(stat) => change(axis, { stat })}
			/>
			<OptionSelect
				label={copy.terms.games.label}
				value={state.playoffs}
				options={playoffs}
				onChange={(value) => change(axis, { playoffs: value })}
			/>
		</AxisRow>
	);
};
