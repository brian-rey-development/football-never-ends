import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { useState } from "react";
import { Button, Cluster, Stack, Text, TextArea } from "@fne/ui";
import { copy } from "../../copy.ts";

const JSON_ROWS = 10;

export const Face = ({
	face,
	onChange,
	randomizeFace,
}: {
	face: string;
	onChange: (face: string) => void;
	randomizeFace: () => void;
}) => {
	let parsedFace;
	try {
		parsedFace = JSON.parse(face);
	} catch {}

	const [editJson, setEditJson] = useState(false);

	return (
		<Stack>
			<Cluster gap="md">
				{parsedFace ? (
					<Avatar kind="player" face={parsedFace} frame="lg" />
				) : (
					<Text tone="alert" as="span">
						{copy.customizePlayer.face.invalidJson}
					</Text>
				)}
				<Button onClick={randomizeFace}>
					{copy.customizePlayer.randomize}
				</Button>
				<Button
					onClick={() => {
						setEditJson((value) => !value);
					}}
				>
					{copy.customizePlayer.face.editJson}
				</Button>
			</Cluster>
			{editJson ? (
				<TextArea
					label={copy.customizePlayer.face.editJson}
					value={face}
					onChange={(event) => onChange(event.target.value)}
					rows={JSON_ROWS}
					mono
				/>
			) : null}
		</Stack>
	);
};
