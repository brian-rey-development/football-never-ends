import { Button, Cluster, Notice, Panel, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { toWorker } from "../../util/toWorker.ts";

const COPY = copy.dangerZone.skip;

const SKIPS = [
	{
		label: COPY.playoffs,
		run: () => toWorker("toolsMenu", "skipToPlayoffs", undefined),
	},
	{
		label: COPY.beforeDraft,
		run: () => toWorker("toolsMenu", "skipToBeforeDraft", undefined),
	},
	{
		label: COPY.afterDraft,
		run: () => toWorker("toolsMenu", "skipToAfterDraft", undefined),
	},
	{
		label: COPY.preseason,
		run: () => toWorker("toolsMenu", "skipToPreseason", undefined),
	},
];

export const SkipAhead = ({ godMode }: { godMode: boolean }) => (
	<Panel title={COPY.title}>
		<Stack>
			<Notice tone="danger">{richInline(COPY.warning)}</Notice>
			<Cluster>
				{SKIPS.map(({ label, run }) => (
					<Button
						key={label}
						variant="danger"
						disabled={!godMode}
						reason={copy.terms.unavailable.godMode}
						onClick={() => {
							run();
						}}
					>
						{label}
					</Button>
				))}
			</Cluster>
		</Stack>
	</Panel>
);
