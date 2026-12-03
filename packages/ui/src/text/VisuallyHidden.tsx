import type { ReactNode } from "react";

// Text for screen readers that takes no room on screen, such as the name of an icon-only column
export const VisuallyHidden = ({ children }: { children: ReactNode }) => (
	<span className="ds-sr-only">{children}</span>
);
