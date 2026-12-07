import { Button, Notice } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import {
	confirmConsequence,
	leagueName,
} from "../../util/confirmConsequence.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { Block } from "./Block.tsx";

const COPY = copy.dangerZone.skip;

const SKIPS = [
	{
		label: COPY.playoffs,
		destination: COPY.destinations.playoffs,
		run: () => toWorker("toolsMenu", "skipToPlayoffs", undefined),
	},
	{
		label: COPY.beforeDraft,
		destination: COPY.destinations.beforeDraft,
		run: () => toWorker("toolsMenu", "skipToBeforeDraft", undefined),
	},
	{
		label: COPY.afterDraft,
		destination: COPY.destinations.afterDraft,
		run: () => toWorker("toolsMenu", "skipToAfterDraft", undefined),
	},
	{
		label: COPY.preseason,
		destination: COPY.destinations.preseason,
		run: () => toWorker("toolsMenu", "skipToPreseason", undefined),
	},
];

const skip = async (destination: string, run: () => Promise<unknown>) => {
	const confirmed = await confirmConsequence({
		title: fill(COPY.confirm.title, { league: leagueName(), destination }),
		consequences: COPY.confirm.lines,
		confirmLabel: COPY.title,
	});
	if (confirmed) {
		await run();
	}
};

export const SkipAhead = ({ godMode }: { godMode: boolean }) => (
	<Block
		title={COPY.title}
		desc={COPY.desc}
		note={<Notice tone="danger">{COPY.warning}</Notice>}
	>
		{SKIPS.map(({ label, destination, run }) => (
			<Button
				key={label}
				variant="danger"
				disabled={!godMode}
				reason={copy.terms.unavailable.godMode}
				onClick={() => void skip(destination, run)}
			>
				{label}
			</Button>
		))}
	</Block>
);
