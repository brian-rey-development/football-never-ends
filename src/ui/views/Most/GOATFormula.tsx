import type { ReactNode } from "react";
import { copy, fill } from "../../copy.ts";
import { getCols, hasCol } from "../../util/getCols.ts";
import { ActionButton } from "../../components/ActionButton.tsx";
import { helpers } from "../../util/helpers.ts";
import { FunctionDocs } from "../AwardSettings/Documentation.tsx";
import { Cluster, FormField, Notice, Split, Stack, TextArea } from "@fne/ui";
import {
	useGoatFormulaState,
	type FormulaKind,
} from "./useGoatFormulaState.ts";

type Awards = Record<string, string>;

type Props = {
	customAwards: Awards;
	formula: string;
	oldAwards: Awards;
	simpleAwards: Awards;
	stats: string[];
	type: FormulaKind;
};

const EXAMPLE_STAT = "pssYds";

// Tracking-only stats can be used in a formula but have no column to describe them
const descOf = (stat: string) =>
	hasCol(`stat:${stat}`) ? getCols([`stat:${stat}`])[0]!.desc : undefined;

const Variables = ({
	items,
	label,
}: {
	items: [string, string | undefined][];
	label?: (short: string) => string;
}) => (
	<Cluster>
		{items.map(([short, long]) => (
			<abbr key={short} title={long}>
				<code>{label ? label(short) : short}</code>
			</abbr>
		))}
	</Cluster>
);

const AwardVariables = ({ simpleAwards, customAwards, oldAwards }: Props) => (
	<details>
		<summary>{copy.goatFormula.awardVariables}</summary>
		<Stack gap="sm">
			<Variables items={Object.entries(simpleAwards)} />
			<p>
				{copy.goatFormula.awardSettingsBefore}{" "}
				<a href={helpers.leagueUrl(["award_settings"])}>
					{copy.goatFormula.awardSettingsLink}
				</a>
				. {copy.goatFormula.awardSettingsAfter} <code>award.ABBREV</code>.
			</p>
			<Variables
				items={Object.entries(customAwards)}
				label={(short) => fill(copy.goatFormula.awardVariable, { short })}
			/>
			<p>{copy.goatFormula.originalAwards}</p>
			<Variables items={Object.entries(oldAwards)} />
		</Stack>
	</details>
);

const SuffixItem = ({
	suffix,
	children,
}: {
	suffix: string;
	children: ReactNode;
}) => (
	<li>
		<code>{suffix}</code> - {children}
	</li>
);

const Suffixes = ({ type }: { type: FormulaKind }) => (
	<ul>
		<SuffixItem suffix="PerGame">
			{copy.goatFormula.suffixes.perGame}
		</SuffixItem>
		<SuffixItem suffix="Playoffs">
			{copy.goatFormula.suffixes.playoffs}
		</SuffixItem>
		<SuffixItem suffix="PlayoffsPerGame">
			{copy.goatFormula.suffixes.playoffsPerGame}
		</SuffixItem>
		{type === "career" ? (
			<>
				<SuffixItem suffix="Peak">{copy.goatFormula.suffixes.peak}</SuffixItem>
				<SuffixItem suffix="PeakPerGame">
					{copy.goatFormula.suffixes.peakPerGame}
				</SuffixItem>
			</>
		) : null}
	</ul>
);

const IgnoredGames = ({ type }: { type: FormulaKind }) =>
	type === "career" ? (
		<p>
			{copy.goatFormula.ignoredCareerBefore} <code>Peak</code>{" "}
			{copy.goatFormula.and} <code>PeakPerGame</code>{" "}
			{copy.goatFormula.ignoredCareerAfter}
		</p>
	) : (
		<p>{copy.goatFormula.ignoredSeason}</p>
	);

const StatVariables = ({ stats, type }: Props) => (
	<details>
		<summary>{copy.goatFormula.statVariables}</summary>
		<Stack gap="sm">
			<Variables
				items={stats.map((stat): [string, string | undefined] => [
					stat,
					descOf(stat),
				])}
			/>
			<p>
				{fill(copy.goatFormula.totalsBefore, {
					kind: copy.goatFormula.kinds[type],
				})}{" "}
				<code>{EXAMPLE_STAT}PerGame</code>.
			</p>
			<Suffixes type={type} />
			<IgnoredGames type={type} />
		</Stack>
	</details>
);

const Reference = (props: Props) => (
	<Stack>
		<p>{copy.goatFormula.intro}</p>
		<AwardVariables {...props} />
		<StatVariables {...props} />
		<details>
			<summary>{copy.goatFormula.functions}</summary>
			<FunctionDocs />
		</details>
	</Stack>
);

const GOATFormula = (props: Props) => {
	const { formula, setFormula, errorMessage, submitting, save } =
		useGoatFormulaState(props.formula, props.type);
	return (
		<Split>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void save();
				}}
			>
				<Stack>
					<FormField label={copy.goatFormula.label}>
						<TextArea
							label={copy.goatFormula.label}
							value={formula}
							onChange={(event) => setFormula(event.target.value)}
							rows={5}
							mono
						/>
					</FormField>
					<div>
						<ActionButton
							type="submit"
							processing={submitting}
							processingText={copy.goatFormula.updating}
						>
							{copy.goatFormula.save}
						</ActionButton>
					</div>
					{errorMessage ? <Notice tone="danger">{errorMessage}</Notice> : null}
				</Stack>
			</form>
			<Reference {...props} />
		</Split>
	);
};

export default GOATFormula;
