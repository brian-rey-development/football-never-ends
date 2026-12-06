import { useState } from "react";
import { Button, Cluster, Panel, Stack, Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

const COPY = copy.dangerZone.autoSave;

const Status = ({ enabled }: { enabled: boolean }) => (
	<p>
		{COPY.status}{" "}
		<Text tone={enabled ? "win" : "alert"}>
			{enabled ? COPY.enabled : COPY.disabled}
		</Text>
	</p>
);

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

	return (
		<Panel title={COPY.title}>
			<Stack>
				{COPY.paragraphs.map((text) => (
					<p key={text}>{text}</p>
				))}
				<Status enabled={enabled} />
				<Cluster>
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
								onClick={() => change(false, true)}
							>
								{COPY.discard}
							</Button>
						</>
					)}
				</Cluster>
			</Stack>
		</Panel>
	);
};

export default AutoSave;
