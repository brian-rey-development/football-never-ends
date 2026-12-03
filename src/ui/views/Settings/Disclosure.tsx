import { useState, type ReactNode } from "react";
import { Text, TextButton } from "@fne/ui";

type DisclosureProps = {
	closedLabel: string;
	openLabel: string;
	children: ReactNode;
};

// A text button that shows the longer explanation under it, for help that most visits do not need
export const Disclosure = (props: DisclosureProps) => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<TextButton
				className="ds-setting-more"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				{open ? props.openLabel : props.closedLabel}
			</TextButton>
			{open ? (
				<Text tone="sub" as="div" className="ds-setting-help">
					{props.children}
				</Text>
			) : null}
		</>
	);
};
