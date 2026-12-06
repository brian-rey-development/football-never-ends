import type { ChangeEvent } from "react";
import { FormField, Select, Stack, TextField, TextLink } from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { bindValue } from "./bindValue.ts";
import { Face } from "./Face.tsx";
import type { SectionProps } from "./formState.ts";

const NO_PLACEHOLDER = "";

type AppearanceProps = SectionProps & {
	appearanceOption: string;
	onChangeOption: (event: ChangeEvent<HTMLSelectElement>) => void;
	randomizeFace: () => void;
};

const ImageUrlInput = ({ p, handleChange }: SectionProps) => (
	<FormField
		label={copy.customizePlayer.imageUrl}
		hint={richInline(copy.customizePlayer.imageHint, {
			link: (
				<TextLink href="http://imgur.com/" target="_blank">
					{copy.customizePlayer.imgurLink}
				</TextLink>
			),
		})}
	>
		<TextField
			label={copy.customizePlayer.imageUrl}
			placeholder={NO_PLACEHOLDER}
			value={p.imgURL}
			onChange={bindValue(handleChange, "root", "imgURL")}
		/>
	</FormField>
);

export const AppearanceSection = (props: AppearanceProps) => (
	<Stack>
		<FormField label={copy.customizePlayer.appearanceSource}>
			<Select onChange={props.onChangeOption} value={props.appearanceOption}>
				<option value="Cartoon Face">{copy.customizePlayer.cartoonFace}</option>
				<option value="Image URL">{copy.customizePlayer.imageUrl}</option>
			</Select>
		</FormField>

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
	</Stack>
);
