import type { ReactNode } from "react";
import { Popover } from "@fne/ui";
import { copy, fill } from "../copy.ts";

// The spacing classes that callers outside the group still pass are accepted and ignored, since the button spaces itself
export const HelpPopover = ({
	children,
	title,
}: {
	children: ReactNode;
	title?: string;
	className?: string;
}) => (
	<Popover
		label={
			title
				? fill(copy.helpPopover.labelWithTitle, { title })
				: copy.helpPopover.label
		}
		title={title}
	>
		{children}
	</Popover>
);
