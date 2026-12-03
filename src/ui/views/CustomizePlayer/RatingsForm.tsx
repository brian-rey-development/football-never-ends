import { clamp } from "@fne/kernel";
import { Fragment, type ChangeEvent, useState, useEffect } from "react";
import { RATINGS } from "@fne/football";
import { toWorker } from "../../util/toWorker.ts";
import { getCol } from "../../util/getCols.ts";
import { useLocal } from "../../util/local.ts";
import type { FormPlayer } from "./types.ts";
import { getField } from "../../../common/utils.ts";
import type { PlayerRatings } from "@fne/football";
import { copy } from "../../copy.ts";

const rows: {
	[key: string]: string[];
}[][] = [
	[
		{
			[copy.customizePlayer.ratings.groups.physical]: [
				"hgt",
				"stre",
				"spd",
				"endu",
			],
		},
		{ [copy.terms.passing.label]: ["thv", "thp", "tha"] },
		{
			[copy.customizePlayer.ratings.groups.rushRec]: [
				"elu",
				"rtr",
				"hnd",
				"bsc",
			],
		},
	],
	[
		{ [copy.terms.blocking.label]: ["pbk", "rbk"] },
		{ [copy.terms.defense.label]: ["pcv", "tck", "prs", "rns"] },
		{ [copy.terms.kicking.label]: ["kpw", "kac", "ppw", "pac"] },
	],
];

type RatingsRow = FormPlayer["ratings"][number];

const RatingsForm = ({
	handleChange,
	pos,
	ratingsRow,
}: {
	handleChange: (
		type: string,
		field: string,
		event: ChangeEvent<HTMLInputElement>,
	) => void;
	pos: string;
	ratingsRow: RatingsRow;
}) => {
	const { godMode } = useLocal(["godMode"]);

	const [ovr, setOvr] = useState(Number(ratingsRow.ovr));

	useEffect(() => {
		let mounted = true;
		(async () => {
			const bounds: Record<string, number> = {};
			for (const key of RATINGS) {
				bounds[key] = clamp(Number(getField(ratingsRow, key)), 0, 100);
			}
			const boundedRatings = { ...ratingsRow, ...bounds } as PlayerRatings; // Every rating is a number once bounded

			const newOvr = await toWorker("main", "ovr", {
				ratings: boundedRatings,
				pos,
			});
			if (mounted) {
				setOvr(newOvr);
			}
		})();

		return () => {
			mounted = false;
		};
	}, [pos, ratingsRow]);

	// Outside god mode the true ratings would reveal what the user's scouts can only estimate, and the per-team estimates live in the worker, so the form shows nothing rather than a made-up number
	const showRating = (
		ratingsRow: RatingsRow,
		rating: string,
		ratingOverride?: number,
	) =>
		godMode
			? (ratingOverride ?? (getField(ratingsRow, rating) as string | number))
			: "";

	return (
		<>
			{rows.map((row, i) => {
				return (
					<Fragment key={i}>
						<p>
							{copy.customizePlayer.ratings.overall}{" "}
							{Number.isNaN(ovr) ? (
								<span className="text-danger">
									{copy.customizePlayer.ratings.error}
								</span>
							) : (
								showRating(ratingsRow, "ovr", ovr)
							)}
						</p>
						<div className="row">
							{row.map((block, j) => {
								return (
									<div key={j} className="col-4">
										{Object.entries(block).map(([title, ratings]) => {
											return (
												<Fragment key={title}>
													<h3>{title}</h3>
													{ratings.map((rating) => {
														return (
															<div key={rating} className="mb-3">
																<label
																	className="form-label"
																	htmlFor={`customize-player-rating-${rating}`}
																>
																	{getCol(`rating:${rating}`).desc}
																</label>
																<input
																	type="text"
																	className="form-control"
																	id={`customize-player-rating-${rating}`}
																	onChange={(event) => {
																		handleChange("rating", rating, event);
																	}}
																	value={showRating(ratingsRow, rating)}
																	disabled={!godMode}
																/>
															</div>
														);
													})}
												</Fragment>
											);
										})}
									</div>
								);
							})}
						</div>
					</Fragment>
				);
			})}

			<div className="form-check mb-3">
				<input
					className="form-check-input"
					onChange={(event) => {
						handleChange("rating", "locked", event);
					}}
					type="checkbox"
					checked={!!ratingsRow.locked}
					disabled={!godMode}
					id="checkLockRatings"
				/>
				<label className="form-check-label" htmlFor="checkLockRatings">
					{copy.customizePlayer.ratings.lock}
				</label>
			</div>
		</>
	);
};

export default RatingsForm;
