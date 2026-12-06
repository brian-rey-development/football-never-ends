import type { ReactNode } from "react";

// One message that takes the place of a row's cells after its first, such as an event between games
export const MessageCell = ({
	span,
	children,
}: {
	span: number;
	children: ReactNode;
}) => (
	<td className="ds-left" colSpan={span}>
		{children}
	</td>
);
