import { Stack, Segmented, SectionHeading, Text } from "@fne/ui";
import { useState } from "react";
import { copy } from "../../copy.ts";
import { AnalyticsExample } from "./archetypes/Analytics.tsx";
import { DecisionFlowExample } from "./archetypes/DecisionFlow.tsx";
import { ExplorerExample } from "./archetypes/Explorer.tsx";
import { OverviewExample } from "./archetypes/Overview.tsx";
import { ProfileExample } from "./archetypes/Profile.tsx";
import { WorkspaceExample } from "./archetypes/Workspace.tsx";
import { PiecesExample } from "./archetypes/Pieces.tsx";

const TEXT = copy.designArchetypes;

const EXAMPLES = {
	overview: OverviewExample,
	explorer: ExplorerExample,
	workspace: WorkspaceExample,
	profile: ProfileExample,
	analytics: AnalyticsExample,
	decisionFlow: DecisionFlowExample,
	pieces: PiecesExample,
} as const;

type Kind = keyof typeof EXAMPLES;

const ORDER: Kind[] = [
	"overview",
	"explorer",
	"workspace",
	"profile",
	"analytics",
	"decisionFlow",
];
const KINDS = ORDER.map((id) => ({ id, label: TEXT.kinds[id] }));

const initialKind = (): Kind => {
	const asked = new URLSearchParams(location.search).get("archetype");
	return KINDS.find((kind) => kind.id === asked)?.id ?? "overview";
};

// One reference screen per archetype, on fixtures, so T8.9b rebuilds every route against a working example of its layout
export const Archetypes = () => {
	const [kind, setKind] = useState<Kind>(initialKind);
	const Example = EXAMPLES[kind];
	return (
		<Stack gap="md">
			<SectionHeading>{TEXT.heading}</SectionHeading>
			<Text tone="sub" as="p">
				{TEXT.jobs[kind]}
			</Text>
			<Segmented
				label={TEXT.heading}
				items={KINDS}
				value={kind}
				onChange={setKind}
			/>
			<Example />
		</Stack>
	);
};
