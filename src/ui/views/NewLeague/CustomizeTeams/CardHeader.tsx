import { copy } from "../../../copy.ts";
import { useState } from "react";
import clsx from "clsx";
import { selectOnMount } from "../../../util/refCallbacks.ts";
import { DeleteButton, EditButton } from "./CardButtons.tsx";

const RenameForm = ({
	controlledName,
	setControlledName,
	onRename,
	onDone,
}: {
	controlledName: string;
	setControlledName: (name: string) => void;
	onRename: (name: string) => void;
	onDone: () => void;
}) => {
	return (
		<form
			className="d-flex"
			onSubmit={(event) => {
				event.preventDefault();
				onRename(controlledName);
				onDone();
			}}
			style={{ maxWidth: 300 }}
		>
			<input
				ref={selectOnMount}
				type="text"
				className="form-control me-2"
				value={controlledName}
				onChange={(event) => {
					setControlledName(event.target.value);
				}}
			/>
			<button type="submit" className="btn btn-primary">
				{copy.buttons.save}
			</button>
		</form>
	);
};

const MoveButton = ({
	title,
	icon,
	onClick,
	disabled,
}: {
	title: string;
	icon: string;
	onClick: () => void;
	disabled: boolean;
}) => (
	<button
		className="ms-2 btn btn-link p-0 border-0 text-reset"
		title={title}
		aria-label={title}
		type="button"
		onClick={onClick}
		disabled={disabled}
	>
		<span className={icon} />
	</button>
);

type HeaderProps = {
	alignButtonsRight?: boolean;
	name: string;
	onDelete: () => void;
	onMoveDown: () => void;
	onMoveUp: () => void;
	disableDelete: boolean;
	disableMoveUp: boolean;
	disableMoveDown: boolean;
};

const HeaderButtons = ({
	alignButtonsRight,
	name,
	onDelete,
	onMoveDown,
	onMoveUp,
	disableDelete,
	disableMoveUp,
	disableMoveDown,
	onStartRename,
}: HeaderProps & { onStartRename: () => void }) => (
	<div className="d-flex">
		<button
			type="button"
			className={clsx(
				"btn btn-link p-0 border-0 text-reset",
				alignButtonsRight ? "me-auto" : "me-2",
			)}
			onClick={onStartRename}
		>
			{name}
		</button>
		<MoveButton
			title={copy.customizeTeams.moveUp}
			icon="glyphicon glyphicon-menu-left"
			onClick={onMoveUp}
			disabled={disableMoveUp}
		/>
		<MoveButton
			title={copy.customizeTeams.moveDown}
			icon="glyphicon glyphicon-menu-right"
			onClick={onMoveDown}
			disabled={disableMoveDown}
		/>
		<EditButton onClick={onStartRename} />
		<DeleteButton disabled={disableDelete} onClick={onDelete} />
	</div>
);

export const CardHeader = ({
	onRename,
	...headerProps
}: HeaderProps & { onRename: (name: string) => void }) => {
	const [renaming, setRenaming] = useState(false);
	const [controlledName, setControlledName] = useState(headerProps.name);

	return (
		<div className={clsx("card-header", renaming ? "p-1" : "px-2")}>
			{renaming ? (
				<RenameForm
					controlledName={controlledName}
					setControlledName={setControlledName}
					onRename={onRename}
					onDone={() => {
						setRenaming(false);
					}}
				/>
			) : (
				<HeaderButtons
					{...headerProps}
					onStartRename={() => {
						setRenaming(true);
					}}
				/>
			)}
		</div>
	);
};
