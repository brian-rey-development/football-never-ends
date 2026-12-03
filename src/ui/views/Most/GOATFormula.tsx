import { copy, fill } from "../../copy.ts";
import { useState } from "react";
import { toWorker } from "../../util/toWorker.ts";
import { getCols, hasCol } from "../../util/getCols.ts";
import { ActionButton } from "../../components/ActionButton.tsx";
import { helpers } from "../../util/helpers.ts";
import { FunctionDocs } from "../AwardSettings/Documentation.tsx";

const GOATFormula = ({
	customAwards,
	formula,
	oldAwards,
	simpleAwards,
	stats,
	type,
}: {
	customAwards: Record<string, string>;
	formula: string;
	oldAwards: Record<string, string>;
	simpleAwards: Record<string, string>;
	stats: string[];
	type: "career" | "season";
}) => {
	const [goatFormula, setGoatFormula] = useState(formula);
	const [errorMessage, setErrorMessage] = useState<string | undefined>();
	const [submitting, setSubmitting] = useState(false);

	// Tracking-only stats can be used in a formula but have no column to describe them
	const descOf = (stat: string) =>
		hasCol(`stat:${stat}`) ? getCols([`stat:${stat}`])[0]!.desc : undefined;

	const exampleStat = "pssYds";

	return (
		<div className="row">
			<form
				className="col-md-6 mb-3"
				onSubmit={async (event) => {
					event.preventDefault();

					setErrorMessage(undefined);
					setSubmitting(true);

					try {
						await toWorker("main", "setGOATFormula", {
							formula: goatFormula,
							type,
						});
					} catch (error) {
						setErrorMessage(error.message);
					}
					setSubmitting(false);
				}}
			>
				<div className="mb-2 overflow-auto small-scrollbar">
					<label className="form-label" htmlFor="goat-formula">
						{copy.goatFormula.label}
					</label>
					<textarea
						className="form-control"
						id="goat-formula"
						rows={5}
						value={goatFormula}
						onChange={(event) => {
							setGoatFormula(event.target.value);
						}}
					/>
				</div>
				<ActionButton
					type="submit"
					processing={submitting}
					processingText={copy.goatFormula.updating}
				>
					{copy.goatFormula.save}
				</ActionButton>
				{errorMessage ? (
					<p className="text-danger mt-2 mb-0">{errorMessage}</p>
				) : null}
			</form>
			<div className="col-md-6">
				<p>{copy.goatFormula.intro}</p>
				<details className="mb-3">
					<summary>{copy.goatFormula.awardVariables}</summary>
					<ul
						className="list-unstyled"
						style={{
							columnWidth: 100,
						}}
					>
						{Object.entries(simpleAwards).map(([short, long]) => (
							<li key={short}>
								<abbr className="font-monospace" title={long}>
									{short}
								</abbr>
							</li>
						))}
					</ul>
					<p>
						{copy.goatFormula.awardSettingsBefore}{" "}
						<a href={helpers.leagueUrl(["award_settings"])}>
							{copy.goatFormula.awardSettingsLink}
						</a>
						. {copy.goatFormula.awardSettingsAfter} <code>award.ABBREV</code>.
					</p>
					<ul
						className="list-unstyled"
						style={{
							columnWidth: 100,
						}}
					>
						{Object.entries(customAwards).map(([short, long]) => (
							<li key={short}>
								<abbr className="font-monospace" title={long}>
									{fill(copy.goatFormula.awardVariable, { short })}
								</abbr>
							</li>
						))}
					</ul>
					<p>{copy.goatFormula.originalAwards}</p>
					<ul
						className="list-unstyled mb-0"
						style={{
							columnWidth: 100,
						}}
					>
						{Object.entries(oldAwards).map(([short, long]) => (
							<li key={short}>
								<abbr className="font-monospace" title={long}>
									{short}
								</abbr>
							</li>
						))}
					</ul>
				</details>
				<details className="mb-3">
					<summary>{copy.goatFormula.statVariables}</summary>
					<ul
						className="list-unstyled"
						style={{
							columnWidth: 100,
						}}
					>
						{stats.map((stat) => (
							<li key={stat}>
								<abbr className="font-monospace" title={descOf(stat)}>
									{stat}
								</abbr>
							</li>
						))}
					</ul>
					<p>
						{fill(copy.goatFormula.totalsBefore, {
							kind: copy.goatFormula.kinds[type],
						})}{" "}
						<code>{exampleStat}PerGame</code>.
					</p>
					<ul className="list-unstyled">
						<li>
							<code>PerGame</code> - {copy.goatFormula.suffixes.perGame}
						</li>
						<li>
							<code>Playoffs</code> - {copy.goatFormula.suffixes.playoffs}
						</li>
						<li>
							<code>PlayoffsPerGame</code> -{" "}
							{copy.goatFormula.suffixes.playoffsPerGame}
						</li>
						{type === "career" ? (
							<>
								<li>
									<code>Peak</code> - {copy.goatFormula.suffixes.peak}
								</li>
								<li>
									<code>PeakPerGame</code> -{" "}
									{copy.goatFormula.suffixes.peakPerGame}
								</li>
							</>
						) : null}
					</ul>
					{type === "career" ? (
						<p>
							{copy.goatFormula.ignoredCareerBefore} <code>Peak</code>{" "}
							{copy.goatFormula.and} <code>PeakPerGame</code>{" "}
							{copy.goatFormula.ignoredCareerAfter}
						</p>
					) : (
						<p>{copy.goatFormula.ignoredSeason}</p>
					)}
				</details>
				<details className="mb-3">
					<summary>{copy.goatFormula.functions}</summary>

					<FunctionDocs />
				</details>
			</div>
		</div>
	);
};

export default GOATFormula;
