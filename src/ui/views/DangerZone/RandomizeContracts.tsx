import { Button } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import {
	confirmConsequence,
	leagueName,
} from "../../util/confirmConsequence.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { Block } from "./Block.tsx";

const COPY = copy.dangerZone.randomizeContracts;

export const RandomizeContracts = ({ godMode }: { godMode: boolean }) => {
	const { busy, run } = useAction();
	const randomize = async () => {
		const confirmed = await confirmConsequence({
			title: fill(COPY.confirm.title, { league: leagueName() }),
			consequences: COPY.confirm.lines,
			confirmLabel: COPY.action,
		});
		if (!confirmed) {
			return;
		}
		await run(async () => {
			await toWorker("main", "randomizeContracts", undefined);
			showNotification({ text: COPY.done, type: "info" });
		});
	};
	return (
		<Block title={COPY.title} desc={COPY.desc}>
			<Button
				variant="danger"
				busy={busy}
				disabled={!godMode}
				reason={copy.terms.unavailable.godMode}
				onClick={() => void randomize()}
			>
				{COPY.action}
			</Button>
		</Block>
	);
};
