import { useState } from "react";
import { Button, Checkbox, Cluster, Dialog, Stack, TextButton } from "@fne/ui";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { copy } from "../../copy.ts";

type Awards = GameAttributesLeague["awards"];

type Props = {
	awards: Awards;
	onCancel: () => void;
	onImport: (info: {
		awards: Awards;
		deleteExisting: boolean;
	}) => Promise<void>;
	show: boolean;
};

const Choices = ({
	awards,
	selected,
	setSelected,
}: {
	awards: Awards;
	selected: boolean[];
	setSelected: (selected: boolean[]) => void;
}) => (
	<Stack gap="xs">
		<Cluster>
			<TextButton onClick={() => setSelected(awards.map(() => true))}>
				{copy.awardSettings.importModal.selectAll}
			</TextButton>
			<TextButton onClick={() => setSelected(awards.map(() => false))}>
				{copy.awardSettings.importModal.selectNone}
			</TextButton>
		</Cluster>
		{awards.map((award, i) => (
			<Checkbox
				key={i}
				label={`${award.name} (${award.shortName})`}
				checked={selected[i] ?? false}
				onChange={(checked) =>
					setSelected(selected.map((on, j) => (i === j ? checked : on)))
				}
			/>
		))}
	</Stack>
);

// After loading a file, let the user pick which awards to import, and whether to delete the existing awards first
export const ImportModal = ({ awards, onCancel, onImport, show }: Props) => {
	const [selected, setSelected] = useState(() => awards.map(() => true));
	const [deleteExisting, setDeleteExisting] = useState(true);

	// The modal is always rendered so it can animate open/closed, so start over when a new file is loaded
	const [prevAwards, setPrevAwards] = useState(awards);
	if (awards !== prevAwards) {
		setPrevAwards(awards);
		setSelected(awards.map(() => true));
		setDeleteExisting(true);
	}
	const [processing, setProcessing] = useState(false);
	const numSelected = selected.filter(Boolean).length;

	const submit = async () => {
		setProcessing(true);
		try {
			await onImport({
				awards: awards.filter((_, i) => selected[i]),
				deleteExisting,
			});
		} finally {
			setProcessing(false);
		}
	};

	return (
		<Dialog
			open={show}
			onClose={onCancel}
			title={copy.awardSettings.importModal.title}
			footer={
				<>
					<Button busy={processing} onClick={onCancel}>
						{copy.buttons.cancel}
					</Button>
					<Button
						variant="primary"
						busy={processing}
						disabled={numSelected === 0}
						reason={copy.awardSettings.unavailable.noneSelected}
						onClick={() => void submit()}
					>
						{copy.awardSettings.importModal.import}
					</Button>
				</>
			}
		>
			<Stack>
				<Choices
					awards={awards}
					selected={selected}
					setSelected={setSelected}
				/>
				<Checkbox
					label={copy.awardSettings.importModal.deleteExisting}
					checked={deleteExisting}
					onChange={setDeleteExisting}
				/>
			</Stack>
		</Dialog>
	);
};
