import { copy } from "../../copy.ts";

const T = copy.settings.form;

export const godModeRequiredMessage = (
	godModeRequired?: "always" | "existingLeagueOnly",
) => {
	if (godModeRequired === "existingLeagueOnly") {
		return T.godModeRequiredNewLeague;
	}
	return T.godModeRequired;
};
