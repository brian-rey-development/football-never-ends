import { useState } from "react";
import { Button, Cluster, TextButton, TextField } from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { DeleteButton, IconAction } from "./CardButtons.tsx";

type ControlsProps = {
	name: string;
	onDelete: () => void;
	onMoveDown: () => void;
	onMoveUp: () => void;
	disableDelete: boolean;
	disableMoveUp: boolean;
	disableMoveDown: boolean;
	onRename: (name: string) => void;
};

const RenameForm = ({
	name,
	onRename,
	onDone,
}: Pick<ControlsProps, "name" | "onRename"> & { onDone: () => void }) => {
	const [controlledName, setControlledName] = useState(name);
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				onRename(controlledName);
				onDone();
			}}
		>
			<Cluster gap="sm">
				<TextField
					label={fill(copy.customizeTeams.renameNamed, { name })}
					value={controlledName}
					onChange={setControlledName}
				/>
				<Button variant="primary" type="submit">
					{copy.buttons.save}
				</Button>
				<TextButton onClick={onDone}>{copy.buttons.cancel}</TextButton>
			</Cluster>
		</form>
	);
};

const ActionIcons = ({
	name,
	onStartRename,
	...rest
}: Omit<ControlsProps, "onRename"> & { onStartRename: () => void }) => (
	<Cluster gap="xs">
		<IconAction
			icon="chevronLeft"
			label={fill(copy.customizeTeams.moveUpNamed, { name })}
			blocked={
				rest.disableMoveUp ? copy.terms.unavailable.alreadyFirst : undefined
			}
			onClick={rest.onMoveUp}
		/>
		<IconAction
			icon="chevronRight"
			label={fill(copy.customizeTeams.moveDownNamed, { name })}
			blocked={
				rest.disableMoveDown ? copy.terms.unavailable.alreadyLast : undefined
			}
			onClick={rest.onMoveDown}
		/>
		<IconAction
			icon="edit"
			label={fill(copy.customizeTeams.renameNamed, { name })}
			onClick={onStartRename}
		/>
		<DeleteButton
			name={name}
			blocked={
				rest.disableDelete ? copy.customizeTeams.unavailable.lastOne : undefined
			}
			onClick={rest.onDelete}
		/>
	</Cluster>
);

// Move, rename and delete for a conference or a division, with the rename field taking their place while it is open
export const ItemControls = ({ onRename, ...controls }: ControlsProps) => {
	const [renaming, setRenaming] = useState(false);

	return renaming ? (
		<RenameForm
			name={controls.name}
			onRename={onRename}
			onDone={() => setRenaming(false)}
		/>
	) : (
		<ActionIcons {...controls} onStartRename={() => setRenaming(true)} />
	);
};
