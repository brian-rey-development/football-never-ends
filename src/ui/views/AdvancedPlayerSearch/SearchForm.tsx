import {
	Button,
	Cluster,
	Panel,
	SectionHeading,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { PERIOD_CHOICES, PLAYOFF_CHOICES, findChoice } from "./choices.ts";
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

const PlayoffsSelect = ({ inputs }: { inputs: SearchInputs }) => (
	<Select
		aria-label={copy.terms.games.label}
		value={inputs.playoffs}
		onChange={(event) => {
			const next = findChoice(PLAYOFF_CHOICES, event.target.value);
			if (next) {
				inputs.setPlayoffs(next);
			}
		}}
	>
		{PLAYOFF_CHOICES.map((x) => (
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

export const SearchForm = ({
	inputs,
	fetchingPlayers,
	updatePlayers,
}: FormProps) => (
	<Panel title={copy.advancedPlayerSearch.criteria}>
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				updateUrl(inputs);
				await updatePlayers();
			}}
		>
			<Stack gap="lg">
				<Cluster>
					<SeasonRangeSelect inputs={inputs} />
					<SingleSeasonSelect inputs={inputs} />
					<PlayoffsSelect inputs={inputs} />
				</Cluster>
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
				<div>
					<Button
						type="submit"
						variant="primary"
						busy={fetchingPlayers}
						disabled={inputs.filters.some((f) => f.errorMessage)}
						reason={copy.advancedPlayerSearch.unavailable.filterErrors}
					>
						{fetchingPlayers
							? copy.advancedPlayerSearch.loading
							: copy.advancedPlayerSearch.search}
					</Button>
				</div>
			</Stack>
		</form>
	</Panel>
);
