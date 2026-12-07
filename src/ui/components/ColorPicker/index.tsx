import { useState, type CSSProperties } from "react";
import { Button, Popover } from "@fne/ui";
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

export const ColorPicker = ({
	disabled,
	reason,
	onClick,
	onChange,
	style,
	value,
}: {
	disabled?: boolean;
	// Why the swatch is locked while disabled
	reason?: string;
	onClick?: () => void;
	onChange: (hex: string) => void;
	style?: CSSProperties;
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
			trigger={(props) => (
				<Button
					{...props}
					variant="quiet"
					aria-label={copy.colorPicker.pick}
					disabled={disabled ?? false}
					reason={reason ?? ""}
					onClick={() => {
						onClick?.();
						props.onClick();
					}}
					style={swatchStyle(hex, style)}
				/>
			)}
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
