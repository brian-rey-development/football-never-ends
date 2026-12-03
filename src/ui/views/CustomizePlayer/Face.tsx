import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { useState } from "react";
import clsx from "clsx";
import { copy } from "../../copy.ts";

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
		<div className="d-flex gap-3">
			<div style={{ height: 225, width: 150 }}>
				{parsedFace ? (
					<Avatar kind="player" face={parsedFace} />
				) : (
					copy.customizePlayer.face.invalidJson
				)}
			</div>
			<div className="flex-grow-1">
				<div
					className={clsx(
						"d-flex gap-2",
						editJson ? undefined : "mt-4 flex-column align-items-start",
					)}
				>
					<button
						type="button"
						className="btn btn-secondary"
						onClick={randomizeFace}
					>
						{copy.customizePlayer.randomize}
					</button>
					<button
						type="button"
						className="btn btn-secondary"
						onClick={() => {
							setEditJson((value) => !value);
						}}
					>
						{copy.customizePlayer.face.editJson}
					</button>
				</div>
				{editJson ? (
					<textarea
						className="form-control mt-2"
						onChange={(event) => {
							onChange(event.target.value);
						}}
						rows={10}
						value={face}
					/>
				) : null}
			</div>
		</div>
	);
};
