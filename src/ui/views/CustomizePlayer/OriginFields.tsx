import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";
import { RandomButton } from "./RandomButton.tsx";

const CountryField = ({ p, godMode, handleChange, updateP }: SectionProps) => (
	<div className="col-6 mb-3">
		<label className="form-label" htmlFor="customize-player-country">
			{copy.customizePlayer.country}
		</label>
		<div className="input-group">
			<input
				id="customize-player-country"
				type="text"
				className="form-control"
				onChange={handleChange.bind(null, "born", "loc")}
				value={p.born.loc}
				disabled={!godMode}
			/>
			<RandomButton
				disabled={!godMode}
				onRandom={async () => {
					const country = await toWorker("main", "getRandomCountry", undefined);
					updateP((prev) => ({
						...prev,
						born: { ...prev.born, loc: country },
					}));
				}}
			/>
		</div>
	</div>
);

const CollegeField = ({ p, handleChange, updateP }: SectionProps) => (
	<div className="col-6 mb-3">
		<label className="form-label" htmlFor="customize-player-college">
			{copy.customizePlayer.college}
		</label>
		<div className="input-group">
			<input
				id="customize-player-college"
				type="text"
				className="form-control"
				onChange={handleChange.bind(null, "root", "college")}
				value={p.college}
			/>
			<RandomButton
				onRandom={async () => {
					const college = await toWorker("main", "getRandomCollege", undefined);
					updateP((prev) => ({ ...prev, college }));
				}}
			/>
		</div>
	</div>
);

export const OriginFields = (props: SectionProps) => (
	<>
		<CountryField {...props} />
		<CollegeField {...props} />
	</>
);
