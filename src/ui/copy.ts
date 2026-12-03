// Every user-facing string of the football screens and the ds and viz components lives in JSON, so wording changes in one place and a second locale can follow the same shape. Placeholders use the i18next {{name}} syntax
import { configureUiStrings, fill } from "@fne/ui";
import catalog from "./copy.json";

export const copy = catalog;

export { fill };

configureUiStrings({
	...catalog.ds,
	scatter: catalog.player.performance,
	distribution: catalog.viz.distribution,
});
