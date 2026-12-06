import type { ReactNode } from "react";
import { Popover } from "@fne/ui";
import { copy, fill } from "../copy.ts";

export const HelpPopover = ({
	children,
	title,
}: {
	children: ReactNode;
	title?: string;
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
