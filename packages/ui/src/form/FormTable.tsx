import type { ReactNode } from "react";

// A Table whose cells hold fields, such as rows of names and weights. The table runs to the edges of its container, and fields fill their cells
export const FormTable = ({ children }: { children: ReactNode }) => (
	<div className="ds-formtable">{children}</div>
);
