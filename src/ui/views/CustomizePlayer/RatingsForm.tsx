import { clamp } from "@fne/kernel";
import { useState, useEffect } from "react";
import {
	Checkbox,
	FormField,
	FormGrid,
	NumberField,
	Pairs,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { RATINGS } from "@fne/football";
import { toWorker } from "../../util/toWorker.ts";
import { getCol } from "../../util/getCols.ts";
import { useLocal } from "../../util/local.ts";
import type { FormPlayer } from "./types.ts";
import { getField } from "../../../common/utils.ts";
import type { PlayerRatings } from "@fne/football";
import { copy } from "../../copy.ts";
import { bindValue } from "./bindValue.ts";
import type { HandleChange } from "./formState.ts";
import { RATING } from "./limits.ts";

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
	handleChange: HandleChange;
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

	const overall = Number.isNaN(ovr) ? (
		<Text tone="alert" as="span">
			{copy.customizePlayer.ratings.error}
		</Text>
	) : (
		showRating(ratingsRow, "ovr", ovr)
	);

	return (
		<Stack>
			{rows.map((row, i) => {
				return (
					<Stack key={i}>
						<Pairs
							rows={[
								{ label: copy.customizePlayer.ratings.overall, value: overall },
							]}
						/>
						<FormGrid columns={3}>
							{row.map((block, j) => {
								return (
									<Stack key={j} gap="sm">
										{Object.entries(block).map(([title, ratings]) => {
											return (
												<Stack key={title} gap="sm">
													<SectionHeading>{title}</SectionHeading>
													{ratings.map((rating) => {
														const label =
															getCol(`rating:${rating}`).desc ?? rating;
														return (
															<FormField key={rating} label={label}>
																<NumberField
																	label={label}
																	value={String(showRating(ratingsRow, rating))}
																	onChange={bindValue(
																		handleChange,
																		"rating",
																		rating,
																	)}
																	disabled={!godMode}
																	{...RATING}
																/>
															</FormField>
														);
													})}
												</Stack>
											);
										})}
									</Stack>
								);
							})}
						</FormGrid>
					</Stack>
				);
			})}

			<Checkbox
				label={copy.customizePlayer.ratings.lock}
				checked={!!ratingsRow.locked}
				disabled={!godMode}
				onChange={(checked) => {
					handleChange("rating", "locked", {
						target: { value: checked, checked },
					});
				}}
			/>
		</Stack>
	);
};

export default RatingsForm;
