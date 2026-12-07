import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { Button, Cluster, Dialog, Pairs, Select, Stack, Text } from "@fne/ui";

export type RetireJerseyNumberPlayer = {
	pid: number;
	firstName: string;
	lastName: string;
	retirableJerseyNumbers: Record<string, number[]>;
};

const Confirm = confirmable<
	{
		p: RetireJerseyNumberPlayer;
	},
	string | undefined
>(({ show, proceed, p }) => {
	const numbers = Object.keys(p.retirableJerseyNumbers);
	const [number, setNumber] = useState(() => {
		let maxSeasons = -Infinity;
		let selectedNumber;
		for (const number of numbers) {
			const seasons = p.retirableJerseyNumbers[number];
			if (seasons && seasons.length >= maxSeasons) {
				maxSeasons = seasons.length;
				selectedNumber = number;
			}
		}
		return selectedNumber;
	});

	const cancel = () => proceed(undefined);
	const ok = () => proceed(number);

	const years = (number: string) =>
		helpers.yearRanges(p.retirableJerseyNumbers[number] ?? []).join(", ");

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			title={fill(copy.teamHistory.retiredJerseys.dialog.title, {
				name: `${p.firstName} ${p.lastName}`,
			})}
			footer={
				<Cluster>
					<Button variant="primary" onClick={ok}>
						{copy.teamHistory.retiredJerseys.dialog.submit}
					</Button>
					<Button onClick={cancel}>
						{copy.teamHistory.retiredJerseys.cancel}
					</Button>
				</Cluster>
			}
		>
			<Stack>
				{numbers.length > 1 ? (
					<Select
						aria-label={copy.teamHistory.retiredJerseys.dialog.numberLabel}
						onChange={(event) => setNumber(event.target.value)}
						value={number}
					>
						{numbers.map((n) => (
							<option key={n} value={n}>
								#{n} ({years(n)})
							</option>
						))}
					</Select>
				) : (
					<Pairs
						rows={[
							{
								label: copy.teamHistory.retiredJerseys.dialog.numberLabel,
								value: `#${number} (${years(number ?? "")})`,
							},
						]}
					/>
				)}
				<Text tone="sub" as="p">
					{copy.teamHistory.retiredJerseys.permanent}
				</Text>
			</Stack>
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

const playerRetireJerseyNumberDialog = (p: RetireJerseyNumberPlayer) => {
	return confirmFunction({
		p,
	});
};

export default playerRetireJerseyNumberDialog;
