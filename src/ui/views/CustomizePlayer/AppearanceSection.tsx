import type { ChangeEvent } from "react";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { Face } from "./Face.tsx";
import type { SectionProps } from "./formState.ts";

type AppearanceProps = SectionProps & {
	appearanceOption: string;
	onChangeOption: (event: ChangeEvent<HTMLSelectElement>) => void;
	randomizeFace: () => void;
};

const ImageUrlInput = ({ p, handleChange }: SectionProps) => (
	<div className="my-3">
		<label className="form-label" htmlFor="customize-player-img-url">
			{copy.customizePlayer.imageUrl}
		</label>
		<input
			id="customize-player-img-url"
			type="text"
			className="form-control"
			onChange={handleChange.bind(null, "root", "imgURL")}
			value={p.imgURL}
		/>
		<span className="text-body-secondary">
			{richInline(copy.customizePlayer.imageHint, {
				link: (
					<a href="http://imgur.com/" target="_blank">
						{copy.customizePlayer.imgurLink}
					</a>
				),
			})}
		</span>
	</div>
);

export const AppearanceSection = (props: AppearanceProps) => (
	<>
		<h2>{copy.customizePlayer.appearance}</h2>

		<div>
			<label className="form-label" htmlFor="customize-player-appearance">
				{copy.customizePlayer.appearanceHint}
			</label>
			<select
				id="customize-player-appearance"
				className="form-select"
				onChange={props.onChangeOption}
				style={{ maxWidth: "150px" }}
				value={props.appearanceOption}
			>
				<option value="Cartoon Face">{copy.customizePlayer.cartoonFace}</option>
				<option value="Image URL">{copy.customizePlayer.imageUrl}</option>
			</select>
		</div>

		{props.appearanceOption === "Cartoon Face" ? (
			<Face
				face={props.p.face}
				onChange={(face) => {
					props.updateP((prev) => ({ ...prev, face }));
				}}
				randomizeFace={props.randomizeFace}
			/>
		) : (
			<ImageUrlInput {...props} />
		)}
	</>
);
