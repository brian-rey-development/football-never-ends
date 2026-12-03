import type { MouseEvent } from "react";
import { copy } from "../../copy.ts";

export const RandomButton = ({
	onRandom,
	disabled,
}: {
	onRandom: () => Promise<void>;
	disabled?: boolean;
}) => (
	<button
		className="btn btn-secondary"
		type="button"
		disabled={disabled}
		onClick={async (event: MouseEvent) => {
			event.preventDefault();
			await onRandom();
		}}
	>
		{copy.customizePlayer.random}
	</button>
);
