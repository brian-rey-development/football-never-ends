import { useState, type CSSProperties } from "react";
import { OverlayTrigger, Popover } from "react-bootstrap";
import { useOverlayRoot } from "@fne/ui";
import { Sketch } from "./Sketch.tsx";

export const ColorPicker = ({
	disabled,
	onClick,
	onChange,
	style,
	value,
}: {
	disabled?: boolean;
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

	const container = useOverlayRoot();

	return (
		<OverlayTrigger
			trigger="click"
			placement="auto"
			overlay={
				<Popover>
					<Sketch
						color={hex}
						onChange={(color) => {
							setHex(color.hex);
							onChange(color.hex);
						}}
					/>
				</Popover>
			}
			rootClose
			container={container}
		>
			<button
				className="btn btn-link"
				disabled={disabled}
				onClick={onClick}
				style={{
					...style,
					backgroundColor: hex,
				}}
				type="button"
			/>
		</OverlayTrigger>
	);
};
