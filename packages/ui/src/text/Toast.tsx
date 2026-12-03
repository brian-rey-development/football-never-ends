import type { ReactNode } from "react";

// The body of a notification: one line of text and at most one action beside it
export const Toast = ({
	children,
	action,
}: {
	children: ReactNode;
	action?: ReactNode;
}) => (
	<span className="ds-toast">
		<span className="ds-toast-text">{children}</span>
		{action}
	</span>
);
