import type { ReactNode } from "react";

export const StickyBottomButtons = ({
	children,
	isInsideModal,
}: {
	children: ReactNode;
	isInsideModal?: boolean;
}) => {
	// Inside a dialog it sticks to the bottom edge of the dialog body, past its padding
	const bottom = isInsideModal ? "calc(-1 * var(--space-5))" : 0;

	return (
		<div
			className={`alert-bg-color alert-secondary rounded-top ${
				isInsideModal ? "py-2" : "p-2"
			} d-flex settings-buttons`}
			style={{ bottom }}
		>
			{children}
		</div>
	);
};
