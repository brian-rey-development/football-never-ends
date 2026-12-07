import { useState } from "react";
import { ExplorerLayout, Tabs } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Archetypes } from "./Archetypes.tsx";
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
	| "editorial"
	| "archetypes";

const SECTIONS: { id: Section; label: string }[] = [
	{ id: "foundations", label: copy.designIndex.foundations },
	{ id: "components", label: copy.designIndex.components },
	{ id: "charts", label: copy.designIndex.charts },
	{ id: "patterns", label: copy.designIndex.patterns },
	{ id: "screen", label: copy.designIndex.screen },
	{ id: "editorial", label: copy.designIndex.editorial },
	{ id: "archetypes", label: copy.designIndex.archetypes },
];

// ?section= opens one section directly, so the screenshot tool can reach each one
const initialSection = (): Section =>
	SECTIONS.find(
		(s) => s.id === new URLSearchParams(location.search).get("section"),
	)?.id ?? "components";

const SECTION_VIEWS = {
	foundations: Foundations,
	components: Components,
	charts: Charts,
	patterns: Patterns,
	screen: Screen,
	editorial: Editorial,
	archetypes: Archetypes,
} as const;

// Development-only catalog of the component library, rendered with fixtures so it needs no league. Switch the theme from the top bar. An archetype example is a whole page, so it renders without the catalog's own header and shows at its real height
const Design = () => {
	const [section, setSection] = useState<Section>(initialSection);
	const View = SECTION_VIEWS[section];
	if (section === "archetypes") {
		return <View />;
	}
	return (
		<ExplorerLayout
			header={{
				title: copy.designIndex.title,
				tabs: (
					<Tabs
						label={copy.designIndex.sectionsLabel}
						items={SECTIONS}
						value={section}
						onChange={setSection}
					/>
				),
			}}
		>
			<View />
		</ExplorerLayout>
	);
};

export default Design;
