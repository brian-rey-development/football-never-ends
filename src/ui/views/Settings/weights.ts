import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

const T = copy.settings.editors.common;

// A weight of 0 is allowed, it means the row is never picked
export const isInvalidWeight = (weight: number) =>
	Number.isNaN(weight) || weight < 0;

// Created when first needed, since this is rarely used
let percentageFormats:
	| {
			large: Intl.NumberFormat;
			small: Intl.NumberFormat;
	  }
	| undefined;

const getPercentageFormats = () => {
	percentageFormats ??= {
		large: new Intl.NumberFormat(undefined, {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1,
		}),

		// Small percentages would round to 0.0%, which is not useful in long lists like names, so show significant digits instead
		small: new Intl.NumberFormat(undefined, {
			maximumSignificantDigits: 2,
		}),
	};
	return percentageFormats;
};

// Each weight's share of the total, which is its probability of being picked, formatted as a percentage. Invalid weights count as 0
export const getPercentages = (weights: string[]) => {
	const numbers = weights.map((weight) => {
		const number = helpers.localeParseFloat(weight);
		return isInvalidWeight(number) ? 0 : number;
	});
	const total = Math.sumPrecise(numbers);

	return numbers.map((number) => {
		if (total === 0) {
			return "";
		}

		const percentage = (100 * number) / total;
		if (percentage === 0) {
			return "0%";
		}

		const formats = getPercentageFormats();
		const format = percentage >= 1 ? formats.large : formats.small;
		return `${format.format(percentage)}%`;
	});
};

// A value (college name, first name, etc.) and its relative weight (called frequency in the code), both as strings because they are edited in text inputs
export type WeightedRow = {
	name: string;
	frequency: string;
};

// Weights must be non-negative, and if there are any rows, at least one must be positive so something can be picked
export const validateWeights = <T extends { frequency: string }>(
	rows: T[],
	getName: (row: T) => string,
	description: string,
) => {
	let anyPositive = false;
	for (const row of rows) {
		const weight = helpers.localeParseFloat(row.frequency);
		if (isInvalidWeight(weight)) {
			throw new Error(
				fill(T.invalidWeight, {
					weight: row.frequency,
					description,
					name: getName(row),
				}),
			);
		}
		if (weight > 0) {
			anyPositive = true;
		}
	}

	if (rows.length > 0 && !anyPositive) {
		throw new Error(fill(T.noPositiveWeight, { description }));
	}
};
