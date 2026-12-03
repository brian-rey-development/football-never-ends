import type { LabeledFileStoreName } from "../../../common/storeDefs.ts";
import { copy } from "../../copy.ts";

// A file store that is not listed here fails to compile, so a new store cannot reach the picker without a name
const leagueParts: Record<
	LabeledFileStoreName | "startingSeason" | "releasedPlayers",
	string
> = copy.leagueParts;

const leaguePartDescriptions: Record<string, string> = leagueParts;

const LeaguePartPicker = ({
	allKeys,
	keptKeys,
	setKeptKeys,
}: {
	allKeys: string[];
	keptKeys: string[];
	setKeptKeys: (keys: string[]) => void;
}) => {
	if (allKeys.length === 0) {
		return null;
	}

	const keysSorted = Object.keys(leaguePartDescriptions).filter((key) =>
		allKeys.includes(key),
	);
	keysSorted.push(...allKeys.filter((key) => !keysSorted.includes(key)));

	return (
		<div
			className="mb-3"
			role="group"
			aria-labelledby="league-part-picker-label"
		>
			<div className="form-label" id="league-part-picker-label">
				{copy.leaguePartPicker.useFrom}
			</div>

			{keysSorted.map((key) => (
				<div key={key} className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={() => {
								if (keptKeys.includes(key)) {
									setKeptKeys(keptKeys.filter((key2) => key2 !== key));
								} else {
									setKeptKeys([...keptKeys, key]);
								}
							}}
							type="checkbox"
							checked={keptKeys.includes(key)}
						/>
						{leaguePartDescriptions[key] ?? key}
					</label>
				</div>
			))}

			<div className="mt-1">
				<button
					className="btn btn-link p-0"
					onClick={(event) => {
						event.preventDefault();
						setKeptKeys([...allKeys]);
					}}
				>
					{copy.leaguePartPicker.all}
				</button>{" "}
				|{" "}
				<button
					className="btn btn-link p-0"
					onClick={(event) => {
						event.preventDefault();
						setKeptKeys([]);
					}}
				>
					{copy.leaguePartPicker.none}
				</button>
			</div>

			<p className="alert alert-warning my-3">
				{copy.leaguePartPicker.warning}
			</p>
		</div>
	);
};

export default LeaguePartPicker;
