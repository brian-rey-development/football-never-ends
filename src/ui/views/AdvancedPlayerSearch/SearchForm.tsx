import { dropdownKeys } from "../../../common/dropdownKeys.ts";
import { ActionButton } from "../../components/ActionButton.tsx";
import { copy } from "../../copy.ts";
import useDropdownOptions, {
	dropdownOptions,
} from "../../hooks/useDropdownOptions.tsx";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { OptionDropdown } from "../PlayerGraphs/index.tsx";
import { filtersFromEditable } from "./filterEditing.ts";
import { Filters } from "./Filters.tsx";
import { ShowStatTypes } from "./ShowStatTypes.tsx";
import type { SearchInputs } from "./useAdvancedPlayerSearch.ts";

type FormProps = {
	inputs: SearchInputs;
	fetchingPlayers: boolean;
	updatePlayers: () => Promise<void>;
};

const SeasonRangeSelect = ({ inputs }: { inputs: SearchInputs }) => {
	const { seasonStart, seasonEnd, setSeasonRange } = inputs;
	const seasons = useDropdownOptions({ type: "seasons" });

	return (
		<div className="col-12 col-sm-6">
			<div className="input-group">
				<select
					className="form-select"
					value={seasonStart}
					onChange={(event) => {
						const season = Number.parseInt(event.target.value);
						if (season > seasonEnd) {
							setSeasonRange([season, season]);
						} else {
							setSeasonRange([season, seasonEnd]);
						}
					}}
				>
					{seasons.map((x) => {
						return <OptionDropdown key={x.key} value={x} />;
					})}
				</select>
				<span className="input-group-text">{copy.advancedPlayerSearch.to}</span>
				<select
					className="form-select"
					value={seasonEnd}
					onChange={(event) => {
						const season = Number.parseInt(event.target.value);
						if (season < seasonStart) {
							setSeasonRange([season, season]);
						} else {
							setSeasonRange([seasonStart, season]);
						}
					}}
				>
					{seasons.map((x) => {
						return <OptionDropdown key={x.key} value={x} />;
					})}
				</select>
			</div>
		</div>
	);
};

const SingleSeasonSelect = ({ inputs }: { inputs: SearchInputs }) => (
	<div className="col-12 col-sm-6">
		<select
			className="form-select"
			value={inputs.singleSeason}
			onChange={(event) => {
				const newSingleSeason = event.target.value;
				if (
					newSingleSeason === "singleSeason" ||
					newSingleSeason === "totals"
				) {
					inputs.setSingleSeason(newSingleSeason);
				}
			}}
		>
			<option value="singleSeason">
				{copy.advancedPlayerSearch.singleSeason}
			</option>
			<option value="totals">{copy.advancedPlayerSearch.totals}</option>
		</select>
	</div>
);

const PlayoffsSelect = ({ inputs }: { inputs: SearchInputs }) => (
	<div className="col-12 col-sm-6">
		<select
			className="form-select"
			onChange={(event) => {
				const newPlayoffs = dropdownKeys.playoffsCombined.find(
					(key) => key === event.target.value,
				);
				if (newPlayoffs) {
					inputs.setPlayoffs(newPlayoffs);
				}
			}}
			value={inputs.playoffs}
		>
			{dropdownOptions.playoffsCombined.map((x) => {
				return <OptionDropdown key={x.key} value={x} />;
			})}
		</select>
	</div>
);

// This is just to set the URL so ctrl+R works
const updateUrl = (inputs: SearchInputs) => {
	const actualFilters = filtersFromEditable(inputs.filters);
	realtimeUpdate(
		[],
		helpers.leagueUrl([
			"advanced_player_search",
			inputs.seasonStart,
			inputs.seasonEnd,
			inputs.singleSeason,
			inputs.playoffs,
			inputs.statType,
			JSON.stringify(
				actualFilters.map((filter) => {
					return [filter.category, filter.key, filter.operator, filter.value];
				}),
			),
			JSON.stringify(inputs.showStatTypes),
		]),
	);
};

export const SearchForm = ({
	inputs,
	fetchingPlayers,
	updatePlayers,
}: FormProps) => (
	<form
		className="mb-5"
		onSubmit={async (event) => {
			event.preventDefault();
			updateUrl(inputs);
			await updatePlayers();
		}}
	>
		<div className="row row-cols-md-auto g-3 mb-3">
			<SeasonRangeSelect inputs={inputs} />
			<SingleSeasonSelect inputs={inputs} />
			<PlayoffsSelect inputs={inputs} />
		</div>
		<h3>{copy.advancedPlayerSearch.filters}</h3>
		<Filters filters={inputs.filters} setFilters={inputs.setFilters} />
		<h3 className="mt-3">{copy.advancedPlayerSearch.additionalColumns}</h3>
		<ShowStatTypes
			showStatTypes={inputs.showStatTypes}
			setShowStatTypes={inputs.setShowStatTypes}
		/>
		<ActionButton
			className="mt-3"
			disabled={inputs.filters.some((filter) => filter.errorMessage)}
			processing={fetchingPlayers}
			processingText={copy.advancedPlayerSearch.loading}
			type="submit"
		>
			{copy.advancedPlayerSearch.search}
		</ActionButton>
	</form>
);
