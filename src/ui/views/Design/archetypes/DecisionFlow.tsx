import {
	Button,
	DecisionFlowLayout,
	FormField,
	FormGrid,
	NumberField,
	RadioGroup,
	Stack,
	StatGrid,
	Text,
} from "@fne/ui";
import { useState } from "react";
import { copy, fill } from "../../../copy.ts";

const TEXT = copy.designArchetypes.flow;
const ASKING = 14;
const MIN_YEARS = 1;
const MAX_YEARS = 5;
const MAX_SALARY = 40;
const CAP_SPACE = 27.6;

type Kind = "standard" | "frontLoaded" | "backLoaded";

const KINDS = [
	{ id: "standard", label: TEXT.kinds.standard, hint: TEXT.kinds.standardHint },
	{
		id: "frontLoaded",
		label: TEXT.kinds.frontLoaded,
		hint: TEXT.kinds.frontLoadedHint,
	},
	{
		id: "backLoaded",
		label: TEXT.kinds.backLoaded,
		hint: TEXT.kinds.backLoadedHint,
	},
] satisfies { id: Kind; label: string; hint: string }[];

const Consequence = ({ salary, years }: { salary: number; years: number }) => (
	<StatGrid
		size="sm"
		columns={3}
		items={[
			{ label: TEXT.capHit, value: fill(TEXT.money, { m: salary.toFixed(1) }) },
			{
				label: TEXT.capAfter,
				value: fill(TEXT.money, { m: (CAP_SPACE - salary).toFixed(1) }),
			},
			{
				label: TEXT.total,
				value: fill(TEXT.money, { m: (salary * years).toFixed(1) }),
			},
		]}
	/>
);

// Decision flow: the contract offer of the user's concept, one centered panel that says what the choice costs before it is made, with the offer last at the bottom right
export const DecisionFlowExample = () => {
	const [salaryText, setSalary] = useState("12.0");
	const [yearsText, setYears] = useState("4");
	const [kind, setKind] = useState<Kind>("standard");
	const salary = Number.parseFloat(salaryText) || 0;
	const years = Number.parseInt(yearsText, 10) || MIN_YEARS;
	const short = salary < ASKING;
	return (
		<DecisionFlowLayout
			header={{ title: TEXT.title, context: TEXT.context }}
			title={TEXT.panel}
			steps={{
				labels: [TEXT.steps.terms, TEXT.steps.review, TEXT.steps.answer],
				current: 0,
			}}
			actions={
				<>
					<Button variant="quiet">{TEXT.cancel}</Button>
					<Button variant="primary">{TEXT.offer}</Button>
				</>
			}
		>
			<Stack gap="lg">
				<FormGrid columns={2}>
					<FormField
						label={TEXT.salary}
						hint={fill(TEXT.asking, { m: ASKING.toFixed(1) })}
					>
						<NumberField
							value={salaryText}
							onChange={setSalary}
							min={1}
							max={MAX_SALARY}
							step={0.5}
							decimals={1}
							prefix="$"
							suffix="M"
							label={TEXT.salary}
						/>
					</FormField>
					<FormField label={TEXT.years}>
						<NumberField
							value={yearsText}
							onChange={setYears}
							min={MIN_YEARS}
							max={MAX_YEARS}
							step={1}
							label={TEXT.years}
						/>
					</FormField>
				</FormGrid>
				<RadioGroup
					label={TEXT.kind}
					options={KINDS}
					value={kind}
					onChange={setKind}
				/>
				<Consequence salary={salary} years={years} />
				{short ? <Text tone="worse">{TEXT.belowAsking}</Text> : null}
			</Stack>
		</DecisionFlowLayout>
	);
};
