import {
	Button,
	Cluster,
	FormField,
	Icon,
	NumberField,
	Select,
	TextField,
} from "@fne/ui";
import useDropdownOptions from "../../hooks/useDropdownOptions.tsx";
import { copy } from "../../copy.ts";
import { MOOD_AMOUNT, MOOD_DECIMALS } from "./limits.ts";

const NO_PLACEHOLDER = "";

type MoodItem = {
	amount: string | number;
	text: string;
	tid?: number;
};

const CustomMoodItemsForm = ({
	godMode,
	handleChange,
	customMoodItems = [],
}: {
	godMode: boolean;
	handleChange: (
		type: string,
		field: string,
		event: {
			target: {
				value: unknown;
			};
		},
	) => void;
	customMoodItems: MoodItem[] | undefined;
}) => {
	const handleCustomMoodItemsChange = <
		Key extends "amount" | "text" | "tid" | "add" | "delete",
	>(
		index: number,
		field: Key,
		value?: Key extends "tid" ? number : string,
	) => {
		if (field === "delete") {
			customMoodItems.splice(index, 1);
		} else if (field === "add") {
			customMoodItems.push({
				amount: "0",
				text: "",
				tid: undefined,
			});
		} else {
			Object.assign(customMoodItems[index]!, { [field]: value });
		}
		handleChange("root", "customMoodItems", {
			target: {
				value: customMoodItems,
			},
		});
	};

	const teams = useDropdownOptions({ type: "teams", all: true });

	return (
		<>
			{customMoodItems.map(({ amount, text, tid }, i) => {
				return (
					<Cluster key={i}>
						<FormField label={copy.customizePlayer.moodItems.amount}>
							<NumberField
								label={copy.customizePlayer.moodItems.amount}
								value={String(amount)}
								onChange={(value) => {
									handleCustomMoodItemsChange(i, "amount", value);
								}}
								disabled={!godMode}
								decimals={MOOD_DECIMALS}
								{...MOOD_AMOUNT}
							/>
						</FormField>
						<FormField label={copy.customizePlayer.moodItems.text}>
							<TextField
								disabled={!godMode}
								label={copy.customizePlayer.moodItems.text}
								placeholder={NO_PLACEHOLDER}
								value={text}
								onChange={(value) => {
									handleCustomMoodItemsChange(i, "text", value);
								}}
							/>
						</FormField>
						<FormField label={copy.terms.team.label}>
							<Select
								onChange={(event) => {
									const tidValue =
										event.target.value === "all"
											? undefined
											: Number.parseInt(event.target.value);
									handleCustomMoodItemsChange(i, "tid", tidValue);
								}}
								value={tid ?? "all"}
								disabled={!godMode}
							>
								{teams.map((t) => {
									return (
										<option key={t.key} value={t.key}>
											{Array.isArray(t.label) ? t.label[0]!.text : t.label}
										</option>
									);
								})}
							</Select>
						</FormField>
						<Button
							variant="quiet"
							onClick={() => {
								handleCustomMoodItemsChange(i, "delete");
							}}
							title={copy.buttons.delete}
							aria-label={copy.buttons.delete}
							disabled={!godMode}
							reason={copy.terms.unavailable.godMode}
						>
							<Icon name="trash" />
						</Button>
					</Cluster>
				);
			})}
			<Cluster>
				<Button
					onClick={() => {
						handleCustomMoodItemsChange(-1, "add");
					}}
					disabled={!godMode}
					reason={copy.terms.unavailable.godMode}
				>
					{copy.customizePlayer.add}
				</Button>
			</Cluster>
		</>
	);
};

export default CustomMoodItemsForm;
