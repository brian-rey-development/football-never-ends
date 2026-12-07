import { Button } from "@fne/ui";
import { copy } from "../../copy.ts";

export const RandomButton = ({
	onRandom,
	needsGodMode = false,
}: {
	onRandom: () => Promise<void>;
	needsGodMode?: boolean;
}) => (
	<Button
		disabled={needsGodMode}
		reason={copy.terms.unavailable.godMode}
		onClick={async () => {
			await onRandom();
		}}
	>
		{copy.customizePlayer.random}
	</Button>
);
