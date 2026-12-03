import type { FaceConfig } from "facesjs";
import { personFromFace } from "../../../util/flatFace/fromFace.ts";
import {
	collegeKitFor,
	kitFor,
	type Side,
} from "../../../util/flatFace/kits.ts";
import { FlatFace } from "./FlatFace.tsx";
import { copy } from "../../../copy.ts";

const imgStyle = {
	maxHeight: "100%",
	maxWidth: "100%",
};

export type PlayerPictureProps = {
	age?: number;
	colors?: [string, string, string];
	face?: FaceConfig;
	imgURL?: string;
	number?: string;
	// A college program's abbreviation, for a player who wears its jersey
	program?: string;
	// In a game, the visiting team wears its away jersey
	side?: Side;
};

export const PlayerPicture = ({
	age,
	colors,
	face,
	imgURL,
	number,
	program,
	side,
}: PlayerPictureProps) => {
	if (imgURL) {
		return <img alt={copy.terms.player.label} src={imgURL} style={imgStyle} />;
	}
	if (!face) {
		return null;
	}
	const kit =
		program === undefined ? kitFor(colors, side) : collegeKitFor(program);
	return (
		<FlatFace input={personFromFace(face, { age, colors, number })} kit={kit} />
	);
};
