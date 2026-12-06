import { Button } from "@fne/ui";
import { copy } from "../../copy.ts";

export const RandomButton = ({
	onRandom,
	disabled,
}: {
	onRandom: () => Promise<void>;
	disabled?: boolean;
}) => (
	<Button
		disabled={disabled}
		onClick={async () => {
			await onRandom();
		}}
	>
		{copy.customizePlayer.random}
	</Button>
);
