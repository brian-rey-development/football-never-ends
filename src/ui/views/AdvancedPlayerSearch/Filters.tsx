import type { Dispatch, SetStateAction } from "react";
import { PLAYER_STATS_TABLES } from "../../../common/statsTables.ts";
import { allFilters } from "../../../common/advancedPlayerSearch.ts";
import { copy } from "../../copy.ts";
import { getCol } from "../../util/getCols.ts";
import { OptionDropdown } from "../PlayerGraphs/index.tsx";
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

const STAT_TYPES = [
	{ key: "bio", label: copy.advancedPlayerSearch.statTypes.bio },
	{ key: "ratings", label: copy.advancedPlayerSearch.statTypes.ratings },
	...Object.entries(PLAYER_STATS_TABLES).map(([key, info]) => {
		const label = info.name;
		return { key, label };
	}),
];

const CategorySelect = ({
	filter,
	setFilter,
}: {
	filter: Filter;
	setFilter: SetFilter;
}) => (
	<select
		className="form-select"
		value={filter.category}
		onChange={(event) => {
			const newCategory = event.target.value;
			const newKey = Object.keys(allFilters[newCategory]!.options)[0]!;
			setFilter(getInitialFilterEditing(newCategory, newKey, filter));
		}}
		style={{
			width: 150,
		}}
	>
		{STAT_TYPES.map((x) => {
			return <OptionDropdown key={x.key} value={x} />;
		})}
	</select>
);

const KeySelect = ({
	filter,
	setFilter,
}: {
	filter: Filter;
	setFilter: SetFilter;
}) => (
	<select
		className="form-select"
		value={getFilterInfo(filter.category, filter.key).key}
		onChange={(event) => {
			setFilter(
				getInitialFilterEditing(filter.category, event.target.value, filter),
			);
		}}
		style={{
			width: 150,
		}}
	>
		{Object.values(allFilters[filter.category]!.options).map((row, i) => {
			const col = getCol(row.colKey, row.colOverrides);
			return (
				<option key={i} value={row.key} title={col.desc}>
					{col.title}
					{col.desc !== undefined ? ` (${col.desc})` : null}
				</option>
			);
		})}
	</select>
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
				onChange={(value) => {
					setFilter({
						...filter,
						operator: "is exactly",
						value,
					});
				}}
			/>
		);
	}

	const valueType = getFilterInfo(filter.category, filter.key).valueType;
	return (
		<>
			<SelectOperator
				type={valueType}
				value={filter.operator}
				onChange={(operator) => {
					setFilter({
						...filter,
						operator,
					});
				}}
			/>
			<ValueInput
				type={valueType}
				value={filter.value}
				onChange={(value) => {
					setFilter({
						...filter,
						value,
					});
				}}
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
	<div className="d-flex">
		<div className="p-2 rounded d-flex align-items-start gap-2 mb-3 bg-body-secondary me-auto">
			<div className="d-flex filter-wrapper flex-wrap gap-2">
				<div className="d-flex gap-2">
					<CategorySelect filter={filter} setFilter={setFilter} />
					<KeySelect filter={filter} setFilter={setFilter} />
				</div>
				<div className="d-flex gap-2">
					<ValueFields filter={filter} setFilter={setFilter} />
				</div>
			</div>
			<button
				className="text-danger btn btn-link p-0 border-0"
				onClick={onDelete}
				title={copy.advancedPlayerSearch.deleteFilter}
				aria-label={copy.advancedPlayerSearch.deleteFilter}
				style={{ fontSize: 20, marginTop: 3 }}
				type="button"
			>
				<span className="glyphicon glyphicon-remove" />
			</button>
		</div>
	</div>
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
		setFilters((oldFilters) => {
			return oldFilters.map((oldFilter, j) => (i === j ? filter : oldFilter));
		});
	};

	return (
		<div>
			{filters.map((filter, i) => (
				<FilterRow
					key={i}
					filter={filter}
					setFilter={(newFilter) => {
						setFilterAt(i, newFilter);
					}}
					onDelete={() => {
						setFilters((oldFilters) => {
							return oldFilters.filter((oldFilter, j) => i !== j);
						});
					}}
				/>
			))}
			<button
				type="button"
				className="btn btn-secondary"
				onClick={() => {
					setFilters((prev) => {
						return [...prev, getInitialFilterEditing("ratings", "ovr")];
					});
				}}
			>
				{copy.advancedPlayerSearch.addFilter}
			</button>
		</div>
	);
};
