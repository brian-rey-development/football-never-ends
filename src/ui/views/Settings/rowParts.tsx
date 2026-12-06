import type { ReactNode } from "react";
import {
	Button,
	DialogFooter,
	Icon,
	Text,
	ValueField,
	type IconName,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { isInvalidWeight } from "./weights.ts";

export const RowIconButton = ({
	icon,
	label,
	onClick,
}: {
	icon: IconName;
	label: string;
	onClick: () => void;
}) => (
	<Button variant="quiet" title={label} aria-label={label} onClick={onClick}>
		<Icon name={icon} />
	</Button>
);

export const DeleteButton = ({ onClick }: { onClick: () => void }) => (
	<RowIconButton icon="close" label={copy.buttons.delete} onClick={onClick} />
);

export const WeightField = ({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) => (
	<ValueField
		label={copy.settings.editors.common.weight}
		inputMode="decimal"
		value={value}
		aria-invalid={isInvalidWeight(helpers.localeParseFloat(value))}
		onChange={(event) => onChange(event.target.value)}
	/>
);

export const ErrorLine = ({ children }: { children: ReactNode }) => (
	<Text tone="worse" as="p">
		{children}
	</Text>
);

type SaveEvent = { preventDefault: () => void; stopPropagation: () => void };

// Cancel and save under a dialog page, for the pages that return to the list instead of closing the dialog
export const PageFooter = ({
	onCancel,
	onSave,
	saveLabel,
	disabled,
}: {
	onCancel: () => void;
	onSave: (event: SaveEvent) => void;
	saveLabel: string;
	disabled?: boolean;
}) => (
	<DialogFooter>
		<Button onClick={onCancel}>{copy.buttons.cancel}</Button>
		<Button variant="primary" onClick={onSave} disabled={disabled}>
			{saveLabel}
		</Button>
	</DialogFooter>
);
