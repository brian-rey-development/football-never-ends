import { defineView } from "../../util/defineView.ts";
import { loadProgram, processInputs } from "./load.ts";

export default defineView({
	id: "collegeProgram",
	processInputs,
	load: ({ inputs, updateEvents, prevInputs }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("collegeWorld") ||
		inputs.abbrev !== prevInputs?.abbrev ||
		inputs.tab !== prevInputs?.tab
			? loadProgram(inputs.abbrev, inputs.tab)
			: undefined,
});
