import { Button, Panel, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

const COPY = copy.dangerZone.randomizeContracts;

export const RandomizeContracts = ({ godMode }: { godMode: boolean }) => {
	const { busy, run } = useAction();
	return (
		<Panel title={COPY.title}>
			<Stack>
				<p>{COPY.desc}</p>
				<div>
					<Button
						variant="danger"
						busy={busy}
						disabled={!godMode}
						reason={copy.terms.unavailable.godMode}
						onClick={() =>
							run(async () => {
								await toWorker("main", "randomizeContracts", undefined);
								showNotification({ text: COPY.done, type: "info" });
							})
						}
					>
						{COPY.title}
					</Button>
				</div>
			</Stack>
		</Panel>
	);
};
