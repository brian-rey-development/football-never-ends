import { useState } from "react";
import { Page, PageHeader, Tabs } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Charts } from "./Charts.tsx";
import { Components } from "./Components.tsx";
import { Editorial } from "./Editorial.tsx";
import { Foundations } from "./Foundations.tsx";
import { Patterns } from "./Patterns.tsx";
import { Screen } from "./Screen.tsx";

type Section =
	| "foundations"
	| "components"
	| "charts"
	| "patterns"
	| "screen"
	| "editorial";

const SECTIONS: { id: Section; label: string }[] = [
	{ id: "foundations", label: copy.designIndex.foundations },
	{ id: "components", label: copy.designIndex.components },
	{ id: "charts", label: copy.designIndex.charts },
	{ id: "patterns", label: copy.designIndex.patterns },
	{ id: "screen", label: copy.designIndex.screen },
	{ id: "editorial", label: copy.designIndex.editorial },
];

// Development-only catalog of the component library, rendered with fixtures so it needs no league. Switch the theme from the top bar
const Design = () => {
	const [section, setSection] = useState<Section>("components");
	return (
		<Page>
			<PageHeader title={copy.designIndex.title} />
			<Tabs
				label={copy.designIndex.sectionsLabel}
				items={SECTIONS}
				value={section}
				onChange={setSection}
			/>
			{section === "foundations" ? <Foundations /> : null}
			{section === "components" ? <Components /> : null}
			{section === "charts" ? <Charts /> : null}
			{section === "patterns" ? <Patterns /> : null}
			{section === "screen" ? <Screen /> : null}
			{section === "editorial" ? <Editorial /> : null}
		</Page>
	);
};

export default Design;
