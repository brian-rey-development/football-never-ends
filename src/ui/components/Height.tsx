import { useLocal } from "../util/local.ts";

const getHeightString = (inches: number, units: "metric" | "us") => {
	if (units === "metric") {
		return `${Math.round(inches * 2.54)} cm`;
	}

	return `${Math.floor(inches / 12)}'${inches % 12}"`;
};

export const Height = ({ inches }: { inches: number }) => {
	const { units } = useLocal(["units"]);

	return getHeightString(inches, units);
};
