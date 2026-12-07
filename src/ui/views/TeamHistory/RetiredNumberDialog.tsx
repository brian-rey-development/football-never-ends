import {
	Button,
	Checkbox,
	Cluster,
	Dialog,
	FormField,
	Select,
	Stack,
	Text,
	TextField,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import type { FranchisePlayer } from "./model.ts";
import type { RetiredForm, RetiredNumberForm } from "./useRetiredNumberForm.ts";

const FIELDS = copy.teamHistory.retiredJerseys.fields;
const OTHER = "other";
const FORM_ID = "retired-number-form";

type FieldProps = { form: RetiredForm; set: RetiredNumberForm["set"] };

const TextFields = ({ form, set }: FieldProps) => (
	<>
		<FormField label={FIELDS.number}>
			<TextField
				label={FIELDS.number}
				placeholder={FIELDS.number}
				value={form.number}
				onChange={(value) => set("number", value)}
			/>
		</FormField>
		<FormField label={FIELDS.seasonRetired}>
			<TextField
				label={FIELDS.seasonRetired}
				placeholder={FIELDS.seasonRetired}
				value={form.seasonRetired}
				onChange={(value) => set("seasonRetired", value)}
			/>
		</FormField>
		<FormField label={FIELDS.seasonTeamInfo} hint={FIELDS.seasonTeamInfoHelp}>
			<TextField
				label={FIELDS.seasonTeamInfo}
				placeholder={FIELDS.seasonTeamInfo}
				value={form.seasonTeamInfo}
				onChange={(value) => set("seasonTeamInfo", value)}
			/>
		</FormField>
		<FormField label={FIELDS.text}>
			<TextField
				label={FIELDS.text}
				placeholder={FIELDS.text}
				value={form.text}
				onChange={(value) => set("text", value)}
			/>
		</FormField>
	</>
);

const PlayerFields = ({
	form,
	set,
	players,
}: FieldProps & { players: FranchisePlayer[] }) => {
	const known = players.some((p) => String(p.pid) === form.pid);
	return (
		<>
			<FormField
				label={FIELDS.selectPlayer}
				hint={copy.teamHistory.retiredJerseys.linkHelp}
			>
				<Select
					aria-label={FIELDS.selectPlayer}
					value={known ? form.pid : OTHER}
					onChange={(e) => {
						if (e.target.value !== OTHER) {
							set("pid", e.target.value);
						}
					}}
				>
					{players.map((p) => (
						<option key={p.pid} value={p.pid}>
							{p.firstName} {p.lastName}
						</option>
					))}
					<option value={OTHER}>{copy.teamHistory.retiredJerseys.other}</option>
				</Select>
			</FormField>
			<FormField label={FIELDS.playerId}>
				<TextField
					label={FIELDS.playerId}
					placeholder={FIELDS.playerId}
					value={form.pid}
					onChange={(value) => set("pid", value)}
				/>
			</FormField>
		</>
	);
};

const Footer = ({ cancel }: { cancel: () => void }) => (
	<Cluster>
		<Button variant="primary" type="submit" form={FORM_ID}>
			{copy.teamHistory.retiredJerseys.save}
		</Button>
		<Button onClick={cancel}>{copy.teamHistory.retiredJerseys.cancel}</Button>
	</Cluster>
);

export const RetiredNumberDialog = ({
	state,
	players,
}: {
	state: RetiredNumberForm;
	players: FranchisePlayer[];
}) => {
	const { form, set, submit, cancel } = state;
	return (
		<Dialog
			open={form !== undefined}
			onClose={cancel}
			title={
				form?.index === undefined
					? copy.teamHistory.retiredJerseys.add
					: copy.teamHistory.retiredJerseys.edit
			}
			footer={<Footer cancel={cancel} />}
		>
			{form ? (
				<form
					id={FORM_ID}
					onSubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
				>
					<Stack>
						<TextFields form={form} set={set} />
						<Checkbox
							label={FIELDS.linkToPlayer}
							checked={form.linkToPlayer}
							onChange={(checked) => set("linkToPlayer", checked)}
						/>
						{form.linkToPlayer ? (
							<PlayerFields form={form} set={set} players={players} />
						) : null}
						<Text tone="sub" as="p">
							{copy.teamHistory.retiredJerseys.permanent}
						</Text>
					</Stack>
				</form>
			) : null}
		</Dialog>
	);
};
