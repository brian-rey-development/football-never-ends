import g from "../../../util/g.ts";

// Turn off fuzz in multi team mode, because it doesn't have any meaning there in its current form. The check for
// existence of variables is because this is sometimes called in league upgrade code when g is not available.
export const isFuzzDisabled = () =>
	(Object.hasOwn(g, "userTids") && g.get("userTids").length > 1) ||
	(Object.hasOwn(g, "godMode") && g.get("godMode"));
