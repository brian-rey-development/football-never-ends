import { Button, Cluster, Select, Stack } from "@fne/ui";
import type { Dispatch, SetStateAction } from "react";
import { allFilters } from "../../../common/advancedPlayerSearch.ts";
import { copy } from "../../copy.ts";
import { getCol } from "../../util/getCols.ts";
import { FILTER_CATEGORIES } from "./choices.ts";
import { SelectOperator, SelectTeam, ValueInput } from "./FilterControls.tsx";
import {
	getFilterInfo,
	getInitialFilterEditing,
	withValidation,
	type AdvancedPlayerSearchFilterEditing,
} from "./filterEditing.ts";

type Filter = AdvancedPlayerSearchFilterEditing;
type SetFilters = Dispatch<SetStateAction<Filter[]>>;
type SetFilter = (filter: Filter) => void;

const CategorySelect = ({
	filter,
	setFilter,
}: {
	filter: Filter;
	setFilter: SetFilter;
}) => (
	<Select
		aria-label={copy.advancedPlayerSearch.category}
		value={filter.category}
		onChange={(event) => {
			const newCategory = event.target.value;
			const newKey = Object.keys(allFilters[newCategory]!.options)[0]!;
			setFilter(getInitialFilterEditing(newCategory, newKey, filter));
		}}
	>
		{FILTER_CATEGORIES.map((x) => (
			<option key={x.key} value={x.key}>
				{x.label}
			</option>
		))}
	</Select>
);

const KeySelect = ({
	filter,
	setFilter,
}: {
	filter: Filter;
	setFilter: SetFilter;
}) => (
	<Select
		aria-label={copy.advancedPlayerSearch.field}
		value={getFilterInfo(filter.category, filter.key).key}
		onChange={(event) => {
			setFilter(
				getInitialFilterEditing(filter.category, event.target.value, filter),
			);
		}}
	>
		{Object.values(allFilters[filter.category]!.options).map((row) => {
			const col = getCol(row.colKey, row.colOverrides);
			return (
				<option key={row.key} value={row.key} title={col.desc}>
					{col.title}
					{col.desc !== undefined ? ` (${col.desc})` : null}
				</option>
			);
		})}
	</Select>
);

const ValueFields = ({
	filter,
	setFilter,
}: {
	filter: Filter;
	setFilter: SetFilter;
}) => {
	if (filter.key === "abbrev") {
		return (
			<SelectTeam
				value={filter.value}
				onChange={(value) =>
					setFilter({ ...filter, operator: "is exactly", value })
				}
			/>
		);
	}
	const { valueType } = getFilterInfo(filter.category, filter.key);
	return (
		<>
			<SelectOperator
				type={valueType}
				value={filter.operator}
				onChange={(operator) => setFilter({ ...filter, operator })}
			/>
			<ValueInput
				value={filter.value}
				onChange={(value) => setFilter({ ...filter, value })}
				errorMessage={filter.errorMessage}
			/>
		</>
	);
};

const FilterRow = ({
	filter,
	setFilter,
	onDelete,
}: {
	filter: Filter;
	setFilter: SetFilter;
	onDelete: () => void;
}) => (
	<Cluster>
		<CategorySelect filter={filter} setFilter={setFilter} />
		<KeySelect filter={filter} setFilter={setFilter} />
		<ValueFields filter={filter} setFilter={setFilter} />
		<Button variant="quiet" onClick={onDelete}>
			{copy.advancedPlayerSearch.deleteFilter}
		</Button>
	</Cluster>
);

export const Filters = ({
	filters,
	setFilters,
}: {
	filters: Filter[];
	setFilters: SetFilters;
}) => {
	const setFilterAt = (i: number, filter: Filter) => {
		withValidation(filter);
		setFilters((old) => old.map((f, j) => (i === j ? filter : f)));
	};
	return (
		<Stack gap="sm">
			{filters.map((filter, i) => (
				<FilterRow
					key={i}
					filter={filter}
					setFilter={(next) => setFilterAt(i, next)}
					onDelete={() => setFilters((old) => old.filter((_, j) => i !== j))}
				/>
			))}
			<div>
				<Button
					onClick={() =>
						setFilters((prev) => [
							...prev,
							getInitialFilterEditing("ratings", "ovr"),
						])
					}
				>
					{copy.advancedPlayerSearch.addFilter}
				</Button>
			</div>
		</Stack>
	);
};
