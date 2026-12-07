import {
	Button,
	FilterBar,
	SectionHeading,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import type { FormEvent, ReactNode } from "react";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { PERIOD_CHOICES, findChoice } from "./choices.ts";
import { GamesFilter } from "../../components/leagueTable/filters.tsx";
import { filtersFromEditable } from "./filterEditing.ts";
import { Filters } from "./Filters.tsx";
import { ShowStatTypes } from "./ShowStatTypes.tsx";
import type { SearchInputs } from "./useAdvancedPlayerSearch.ts";

type FormProps = {
	inputs: SearchInputs;
	fetchingPlayers: boolean;
	updatePlayers: () => Promise<void>;
};

const SeasonOptions = () => {
	const { season, startingSeason } = useLocal(["season", "startingSeason"]);
	const seasons = Array.from(
		{ length: season - startingSeason + 1 },
		(_, i) => season - i,
	);
	return seasons.map((s) => (
		<option key={s} value={s}>
			{s}
		</option>
	));
};

const SeasonRangeSelect = ({ inputs }: { inputs: SearchInputs }) => {
	const { seasonStart, seasonEnd, setSeasonRange } = inputs;
	return (
		<>
			<Select
				aria-label={copy.advancedPlayerSearch.fromSeason}
				value={seasonStart}
				onChange={(event) => {
					const start = Number(event.target.value);
					setSeasonRange([start, Math.max(start, seasonEnd)]);
				}}
			>
				<SeasonOptions />
			</Select>
			<Text tone="sub">{copy.advancedPlayerSearch.to}</Text>
			<Select
				aria-label={copy.advancedPlayerSearch.toSeason}
				value={seasonEnd}
				onChange={(event) => {
					const end = Number(event.target.value);
					setSeasonRange([Math.min(seasonStart, end), end]);
				}}
			>
				<SeasonOptions />
			</Select>
		</>
	);
};

const SingleSeasonSelect = ({ inputs }: { inputs: SearchInputs }) => (
	<Select
		aria-label={copy.advancedPlayerSearch.period}
		value={inputs.singleSeason}
		onChange={(event) => {
			const next = findChoice(PERIOD_CHOICES, event.target.value);
			if (next) {
				inputs.setSingleSeason(next);
			}
		}}
	>
		{PERIOD_CHOICES.map((x) => (
			<option key={x.key} value={x.key}>
				{x.label}
			</option>
		))}
	</Select>
);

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
				actualFilters.map((filter) => [
					filter.category,
					filter.key,
					filter.operator,
					filter.value,
				]),
			),
			JSON.stringify(inputs.showStatTypes),
		]),
	);
};

const FORM_ID = "advanced-player-search-filters";

const runSearch =
	(inputs: SearchInputs, updatePlayers: () => Promise<void>) =>
	async (event: FormEvent) => {
		event.preventDefault();
		updateUrl(inputs);
		await updatePlayers();
	};

// The season range, period, games and the filters that decide who is found, in the strip over the results. Search runs them, and the name search and Columns control sit on the same row
export const SearchControls = ({
	inputs,
	fetchingPlayers,
	updatePlayers,
	search,
	columns,
}: FormProps & { search: ReactNode; columns: ReactNode }) => (
	<Stack gap="md">
		<FilterBar search={search}>
			<SeasonRangeSelect inputs={inputs} />
			<SingleSeasonSelect inputs={inputs} />
			<GamesFilter value={inputs.playoffs} onChange={inputs.setPlayoffs} />
			{columns}
			<Button
				type="submit"
				form={FORM_ID}
				variant="primary"
				busy={fetchingPlayers}
				disabled={inputs.filters.some((f) => f.errorMessage)}
				reason={copy.advancedPlayerSearch.unavailable.filterErrors}
			>
				{fetchingPlayers
					? copy.advancedPlayerSearch.loading
					: copy.advancedPlayerSearch.search}
			</Button>
		</FilterBar>
		<form id={FORM_ID} onSubmit={runSearch(inputs, updatePlayers)}>
			<Stack gap="md">
				<Stack>
					<SectionHeading>{copy.advancedPlayerSearch.filters}</SectionHeading>
					<Filters filters={inputs.filters} setFilters={inputs.setFilters} />
				</Stack>
				<Stack>
					<SectionHeading>
						{copy.advancedPlayerSearch.additionalColumns}
					</SectionHeading>
					<ShowStatTypes
						showStatTypes={inputs.showStatTypes}
						setShowStatTypes={inputs.setShowStatTypes}
					/>
				</Stack>
			</Stack>
		</form>
	</Stack>
);
