import local from "../util/local.ts";
import { defineView } from "../util/defineView.ts";

export default defineView({
	id: "dangerZone",
	load: () => {
		return {
			autoSave: local.autoSave,
		};
	},
});
