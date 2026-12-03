import {
	allFilters,
	numericOperators,
	stringOperators,
	type AdvancedPlayerSearchFilter,
	type NumericOperator,
	type StringOperator,
} from "../../../common/advancedPlayerSearch.ts";
import { assertDefined } from "../../../common/utils.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type AdvancedPlayerSearchFilterEditing = Omit<
	AdvancedPlayerSearchFilter,
	"value"
> & {
	value: string;
	errorMessage: string | undefined;
};

export const getFilterInfo = (category: string, key: string) => {
	const info = allFilters[category]!.options[key];
	assertDefined(info);
	return info;
};

const validateFilter = (filter: AdvancedPlayerSearchFilterEditing) => {
	const info = getFilterInfo(filter.category, filter.key);
	if (info.valueType === "numeric") {
		if (filter.value !== "") {
			const number = helpers.localeParseFloat(filter.value);
			if (!Number.isFinite(number)) {
				return copy.advancedPlayerSearch.mustBeNumber;
			}
		}
	}
};

export const withValidation = (filter: AdvancedPlayerSearchFilterEditing) => {
	filter.errorMessage = validateFilter(filter);
	return filter;
};

export const getInitialFilterEditing = (
	category: string,
	key: string,
	prevFilter?: AdvancedPlayerSearchFilterEditing,
) => {
	const info = getFilterInfo(category, key);
	const prevInfo = prevFilter
		? getFilterInfo(prevFilter.category, prevFilter.key)
		: undefined;

	// Don't retain info from abbrev, since it's kind of weird to do that because it's hidden in the abbrev state
	const prevIsAbbrev =
		prevInfo?.category === "bio" && prevInfo.key === "abbrev";

	const newFilter: AdvancedPlayerSearchFilterEditing = {
		category,
		key,
		errorMessage: undefined,

		// If switching between two string or two numeric fields, keep the operator the same
		operator:
			prevInfo?.valueType === info.valueType && !prevIsAbbrev
				? prevFilter!.operator
				: info.valueType === "string"
					? stringOperators[0]
					: numericOperators[0],

		// Keep the value the same, even if it may now be invalid - validation logic will handle any errors
		value: prevFilter && !prevIsAbbrev ? prevFilter.value : "",
	};

	if (category === "bio" && key === "abbrev") {
		// abbrev gets a special select dropdown, requires some special treatment here too
		newFilter.operator = "is exactly";
		newFilter.value = "$ALL$";
	}

	return withValidation(newFilter);
};

export const filtersToEditable = (
	filters: AdvancedPlayerSearchFilter[],
): AdvancedPlayerSearchFilterEditing[] => {
	return filters.map((filter) => {
		return {
			...filter,
			value: filter.value === null ? "" : String(filter.value),
			errorMessage: undefined,
		};
	});
};

const isNumericOperator = (
	operator: NumericOperator | StringOperator,
): operator is NumericOperator =>
	numericOperators.some((numericOperator) => numericOperator === operator);

export const filtersFromEditable = (
	filters: AdvancedPlayerSearchFilterEditing[],
): AdvancedPlayerSearchFilter[] => {
	return filters.map((filter) => {
		const info = getFilterInfo(filter.category, filter.key);
		const { category, key, operator } = filter;
		if (info.valueType === "numeric" && isNumericOperator(operator)) {
			return {
				category,
				key,
				operator,
				value:
					filter.value === "" ? null : helpers.localeParseFloat(filter.value),
			};
		}
		return {
			category,
			key,
			operator: operator as StringOperator, // A string filter never has a numeric-only operator
			value: filter.value,
		};
	});
};
