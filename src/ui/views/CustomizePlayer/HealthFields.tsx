import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";

const YearOfDeathField = ({ p, godMode, handleChange }: SectionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-year-of-death">
			{copy.customizePlayer.yearOfDeath}
		</label>
		<input
			id="customize-player-year-of-death"
			type="text"
			className="form-control"
			onChange={handleChange.bind(null, "root", "diedYear")}
			value={p.diedYear}
			disabled={!godMode}
		/>
	</div>
);

const HallOfFameField = ({ p, godMode, handleChange }: SectionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-hall-of-fame">
			{copy.customizePlayer.hallOfFame}
		</label>
		<select
			id="customize-player-hall-of-fame"
			className="form-select"
			onChange={handleChange.bind(null, "root", "hof")}
			value={p.hof ? "yes" : "no"}
			disabled={!godMode}
		>
			<option value="yes">{copy.customizePlayer.yes}</option>
			<option value="no">{copy.customizePlayer.no}</option>
		</select>
	</div>
);

const InjuryButton = ({ p, godMode, updateP }: SectionProps) => {
	if (p.injury.type !== "Healthy" || p.injury.gamesRemaining !== 0) {
		return (
			<button
				className="btn btn-secondary"
				type="button"
				onClick={(event) => {
					event.preventDefault();
					updateP((prev) => ({
						...prev,
						injury: {
							type: "Healthy",
							gamesRemaining: 0,
						},
					}));
				}}
				disabled={!godMode}
			>
				{copy.customizePlayer.heal}
			</button>
		);
	}

	return (
		<button
			className="btn btn-secondary"
			type="button"
			onClick={async (event) => {
				event.preventDefault();

				const injury = await toWorker("main", "getRandomInjury", undefined);
				if (injury.gamesRemaining === 0) {
					injury.gamesRemaining = 1;
				}

				updateP((prev) => ({ ...prev, injury }));
			}}
			disabled={!godMode}
		>
			{copy.customizePlayer.injure}
		</button>
	);
};

const InjuryField = (props: SectionProps) => {
	const { p, godMode, handleChange } = props;
	return (
		<div className="col-sm-6 mb-3">
			<label className="form-label" htmlFor="customize-player-injury">
				{copy.customizePlayer.injuryAndGames}
			</label>
			<div className="input-group">
				<input
					id="customize-player-injury"
					type="text"
					className="form-control"
					aria-label={copy.customizePlayer.injury}
					onChange={handleChange.bind(null, "injury", "type")}
					value={p.injury.type}
					disabled={!godMode}
				/>
				<input
					type="text"
					className="form-control"
					aria-label={copy.customizePlayer.gamesOut}
					onChange={handleChange.bind(null, "injury", "gamesRemaining")}
					value={p.injury.gamesRemaining}
					disabled={!godMode}
					style={{
						maxWidth: 70,
					}}
				/>
				<InjuryButton {...props} />
			</div>
		</div>
	);
};

export const HealthFields = (props: SectionProps) => (
	<>
		<YearOfDeathField {...props} />
		<HallOfFameField {...props} />
		<InjuryField {...props} />
	</>
);
