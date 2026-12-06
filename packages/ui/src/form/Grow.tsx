import type { ReactNode } from "react";

// Takes the room a Cluster leaves beside fixed-size neighbours, such as a team mark or a portrait, and wraps under them when the row is too narrow
export const Grow = ({ children }: { children: ReactNode }) => (
	<div className="ds-grow">{children}</div>
);
