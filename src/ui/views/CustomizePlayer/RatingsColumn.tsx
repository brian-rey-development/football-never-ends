import type { MouseEvent } from "react";
import { Button, Cluster, Icon, SectionHeading, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";
import RatingsForm from "./RatingsForm.tsx";

type RatingsPanelProps = SectionProps & {
	autoPos: string;
	adjustRatings: (amount: number) => (event: MouseEvent) => void;
};

const RatingsActions = ({
	p,
	godMode,
	autoPos,
	updateP,
	adjustRatings,
}: RatingsPanelProps) => (
	<Cluster>
		<Button
			title={copy.customizePlayer.randomizeRatingsTip}
			onClick={async () => {
				const { hgt, ratings } = await toWorker("main", "getRandomRatings", {
					age: Number.parseInt(String(p.age)),
					pos: p.pos ?? autoPos,
				});

				updateP((prev) => {
					const newRatings = [...prev.ratings];
					const r = newRatings.length - 1;
					newRatings[r] = { ...newRatings[r]!, ...ratings };
					return { ...prev, hgt, ratings: newRatings };
				});
			}}
			disabled={!godMode}
			reason={copy.terms.unavailable.godMode}
		>
			{copy.customizePlayer.randomize}
		</Button>
		<Button
			onClick={adjustRatings(-1)}
			disabled={!godMode}
			reason={copy.terms.unavailable.godMode}
			title={copy.customizePlayer.decreaseRatings}
			aria-label={copy.customizePlayer.decreaseRatings}
		>
			<Icon name="minus" />
		</Button>
		<Button
			onClick={adjustRatings(1)}
			disabled={!godMode}
			reason={copy.terms.unavailable.godMode}
			title={copy.customizePlayer.increaseRatings}
			aria-label={copy.customizePlayer.increaseRatings}
		>
			<Icon name="plus" />
		</Button>
	</Cluster>
);

export const RatingsPanel = (props: RatingsPanelProps) => {
	const { p, handleChange, autoPos } = props;
	return (
		<Stack gap="md">
			<Cluster spread>
				<SectionHeading>{copy.customizePlayer.ratingsHeading}</SectionHeading>
				<RatingsActions {...props} />
			</Cluster>
			<RatingsForm
				handleChange={handleChange}
				pos={p.pos ?? autoPos}
				ratingsRow={p.ratings.at(-1)!}
			/>
		</Stack>
	);
};
