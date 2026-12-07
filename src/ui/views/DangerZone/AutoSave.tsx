import { useState } from "react";
import { Button, Pairs } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import {
	confirmConsequence,
	leagueName,
} from "../../util/confirmConsequence.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { Block } from "./Block.tsx";

const COPY = copy.dangerZone.autoSave;

const AutoSave = ({
	autoSave,
	godMode,
}: {
	autoSave: boolean;
	godMode: boolean;
}) => {
	const { busy, run } = useAction();
	const [enabled, setEnabled] = useState(autoSave);

	const change = (next: boolean, discard?: true) =>
		run(async () => {
			if (discard) {
				await toWorker("main", "discardUnsavedProgress", undefined);
			}
			await toWorker("main", "setAutoSave", next);
			setEnabled(next);
		});

	const discard = async () => {
		const confirmed = await confirmConsequence({
			title: fill(COPY.confirm.title, { league: leagueName() }),
			consequences: COPY.confirm.lines,
			confirmLabel: COPY.discard,
		});
		if (confirmed) {
			await change(false, true);
		}
	};

	return (
		<Block
			title={COPY.title}
			desc={
				<>
					{COPY.paragraphs.join(" ")}
					<Pairs
						rows={[
							{
								label: COPY.status,
								value: enabled ? COPY.enabled : COPY.disabled,
							},
						]}
					/>
				</>
			}
		>
			{enabled ? (
				<Button
					busy={busy}
					disabled={!godMode}
					reason={copy.terms.unavailable.godMode}
					onClick={() => change(false)}
				>
					{COPY.disable}
				</Button>
			) : (
				<>
					<Button
						variant="primary"
						busy={busy}
						disabled={!godMode}
						reason={copy.terms.unavailable.godMode}
						onClick={() => change(true)}
					>
						{COPY.saveAndEnable}
					</Button>
					<Button
						variant="danger"
						busy={busy}
						disabled={!godMode}
						reason={copy.terms.unavailable.godMode}
						onClick={() => void discard()}
					>
						{COPY.discard}
					</Button>
				</>
			)}
		</Block>
	);
};

export default AutoSave;
