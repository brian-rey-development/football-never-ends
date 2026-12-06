import type { ReactNode } from "react";

// A face beside a name and the line under it, kept on one row inside a table cell
export const PersonLabel = ({
	face,
	children,
}: {
	face: ReactNode;
	children: ReactNode;
}) => (
	<span className="ds-person">
		{face}
		<span>{children}</span>
	</span>
);
