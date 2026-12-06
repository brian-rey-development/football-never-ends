import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useDropdownOptions from "../../hooks/useDropdownOptions.tsx";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { AxisRow, OptionSelect, StatSelect, type Axis } from "./AxisRow.tsx";
import { statChoices } from "./model.ts";
import type { PlayerAxis } from "./usePlayerGraphsState.ts";

const NO_PLAYOFF_VERSION = new Set(["bio", "ratings"]);

const CAREER = { key: "career", label: copy.terms.career.label };

const statTypesOf = () => [
	// Keep in sync with statTypes in playerGraphs.ts
	...dropdownOptions.statTypesAdv,
	{ key: "bio", label: copy.playerGraphs.bio },
];

const parseSeason = (value: string) =>
	value === "career" ? "career" : Number.parseInt(value);

export const PickStat = ({
	axis,
	state,
	stats,
	change,
}: {
	axis: Axis;
	state: PlayerAxis;
	stats: string[];
	change: (axis: Axis, patch: Partial<PlayerAxis>) => Promise<void>;
}) => {
	const seasons = useDropdownOptions({ type: "seasons" });
	const playoffs = dropdownOptions.playoffsCombined.filter(
		(x) => x.key === "regularSeason" || !NO_PLAYOFF_VERSION.has(state.statType),
	);
	const draw = async (prev?: { statType: string; stat: string }) => {
		const { stat, statType } = await toWorker("main", "getPlayerGraphStat", {
			prev,
		});
		await change(axis, { stat, statType });
	};
	return (
		<AxisRow axis={axis} onRandom={() => draw()}>
			<OptionSelect
				label={copy.terms.season.label}
				value={state.season}
				options={[CAREER, ...seasons]}
				onChange={(value) => change(axis, { season: parseSeason(value) })}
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
