import { useState, type CSSProperties } from "react";
import { Button, Popover, type PopoverTriggerProps } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Sketch } from "./Sketch.tsx";

const SWATCH_SIZE = 38;

const swatchStyle = (hex: string, style?: CSSProperties): CSSProperties => ({
	width: SWATCH_SIZE,
	height: SWATCH_SIZE,
	border: "var(--stroke-hairline) solid var(--line)",
	borderRadius: "var(--radius-md)",
	padding: 0,
	cursor: "pointer",
	...style,
	backgroundColor: hex,
});

type SwatchProps = {
	hex: string;
	disabled?: boolean;
	reason?: string;
	style?: CSSProperties;
};

const Swatch = ({
	trigger,
	hex,
	disabled,
	reason,
	style,
}: SwatchProps & { trigger: PopoverTriggerProps }) => (
	<Button
		{...trigger}
		variant="quiet"
		aria-label={copy.colorPicker.pick}
		disabled={disabled ?? false}
		reason={reason ?? ""}
		style={swatchStyle(hex, style)}
	/>
);

export const ColorPicker = ({
	value,
	onChange,
	onClick,
	...swatch
}: Omit<SwatchProps, "hex"> & {
	onChange: (hex: string) => void;
	onClick?: () => void;
	value: string;
}) => {
	const [hex, setHex] = useState(value);

	// Update when the value is changed from outside this component, like while it is disabled
	const [prevValue, setPrevValue] = useState(value);
	if (value !== prevValue) {
		setPrevValue(value);
		setHex(value);
	}

	return (
		<Popover
			label={copy.colorPicker.pick}
			onOpen={onClick}
			trigger={(props) => <Swatch {...swatch} hex={hex} trigger={props} />}
		>
			<Sketch
				color={hex}
				onChange={(color) => {
					setHex(color.hex);
					onChange(color.hex);
				}}
			/>
		</Popover>
	);
};
