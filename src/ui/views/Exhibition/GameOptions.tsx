import { Button, Checkbox, Cluster } from "@fne/ui";
import { copy } from "../../copy.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

export const GameOptions = ({
	neutralSite,
	setNeutralSite,
	healInjuries,
	setHealInjuries,
	setSwapHomeAway,
	simmingGame,
}: ExhibitionState) => (
	<Cluster gap="md">
		<Checkbox
			label={copy.exhibition.neutral}
			checked={neutralSite}
			disabled={simmingGame}
			onChange={setNeutralSite}
		/>
		<Checkbox
			label={copy.exhibition.healInjuries}
			checked={healInjuries}
			disabled={simmingGame}
			onChange={setHealInjuries}
		/>
		{neutralSite ? null : (
			<Button
				onClick={() => {
					setSwapHomeAway((swap) => !swap);
				}}
			>
				{copy.exhibition.swapHomeAway}
			</Button>
		)}
	</Cluster>
);
