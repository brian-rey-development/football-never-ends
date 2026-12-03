import type { MouseEvent } from "react";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";
import RatingsForm from "./RatingsForm.tsx";
import RelativesForm from "./RelativesForm.tsx";
import type { PlayerInfoForName } from "./RelativesForm.tsx";

type RatingsColumnProps = SectionProps & {
	autoPos: string;
	playersRelativesList: PlayerInfoForName[];
	adjustRatings: (amount: number) => (event: MouseEvent) => void;
};

const AdjustButtons = ({
	godMode,
	adjustRatings,
}: Pick<RatingsColumnProps, "godMode" | "adjustRatings">) => (
	<div className="ms-1 btn-group">
		<button
			type="button"
			className="btn btn-secondary btn-sm"
			onClick={adjustRatings(-1)}
			disabled={!godMode}
			aria-label={copy.customizePlayer.decreaseRatings}
		>
			<span className="glyphicon glyphicon-minus" />
		</button>
		<button
			type="button"
			className="btn btn-secondary btn-sm"
			onClick={adjustRatings(1)}
			disabled={!godMode}
			aria-label={copy.customizePlayer.increaseRatings}
		>
			<span className="glyphicon glyphicon-plus" />
		</button>
	</div>
);

const RatingsToolbar = ({
	p,
	godMode,
	autoPos,
	updateP,
	adjustRatings,
}: RatingsColumnProps) => (
	<div className="float-end d-flex flex-column">
		<button
			type="button"
			className="btn btn-secondary btn-sm mb-1"
			title={copy.customizePlayer.randomizeRatingsTip}
			onClick={async (event) => {
				event.preventDefault();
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
		>
			{copy.customizePlayer.randomize}
		</button>

		<AdjustButtons godMode={godMode} adjustRatings={adjustRatings} />
	</div>
);

export const RatingsColumn = (props: RatingsColumnProps) => {
	const { p, handleChange, autoPos, playersRelativesList } = props;
	return (
		<>
			<RatingsToolbar {...props} />

			<h2>{copy.customizePlayer.ratingsHeading}</h2>

			<RatingsForm
				handleChange={handleChange}
				pos={p.pos ?? autoPos}
				ratingsRow={p.ratings.at(-1)!}
			/>

			<h2>{copy.customizePlayer.relativesHeading}</h2>

			<RelativesForm
				handleChange={handleChange}
				initialPlayers={playersRelativesList}
				relatives={p.relatives}
			/>
		</>
	);
};
