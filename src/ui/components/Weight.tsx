import { useLocal } from "../util/local.ts";

const getWeightString = (pounds: number, units: "metric" | "us") => {
	if (typeof pounds !== "number") {
		return null;
	}

	if (units === "metric") {
		return `${Math.round(pounds / 2.205)} kg`;
	}

	return `${pounds} lbs`;
};

export const Weight = ({ pounds }: { pounds: number }) => {
	const { units } = useLocal(["units"]);

	return getWeightString(pounds, units);
};
