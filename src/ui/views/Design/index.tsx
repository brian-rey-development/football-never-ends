import { useState } from "react";
import { Page, Tabs } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { Charts } from "./Charts.tsx";
import { Components } from "./Components.tsx";
import { Editorial } from "./Editorial.tsx";
import { Foundations } from "./Foundations.tsx";
import { Patterns } from "./Patterns.tsx";

type Section =
	| "foundations"
	| "components"
	| "charts"
	| "patterns"
	| "editorial";

const SECTIONS: { id: Section; label: string }[] = [
	{ id: "foundations", label: copy.designIndex.foundations },
	{ id: "components", label: copy.designIndex.components },
	{ id: "charts", label: copy.designIndex.charts },
	{ id: "patterns", label: copy.designIndex.patterns },
	{ id: "editorial", label: copy.designIndex.editorial },
];

// Development-only catalog of the component library, rendered with fixtures so it needs no league. Switch the theme from the top bar
const Design = () => {
	useTitleBar({ title: copy.designIndex.title, hideNewWindow: true });
	const [section, setSection] = useState<Section>("components");
	return (
		<Page>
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
			{section === "editorial" ? <Editorial /> : null}
		</Page>
	);
};

export default Design;
