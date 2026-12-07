import type { ReactNode } from "react";

// A cell's long form with the short one that replaces it on a narrow screen, such as "No. 3" and "#3", or a team name and its abbreviation
export const Brief = ({
	full,
	brief,
}: {
	full: ReactNode;
	brief: ReactNode;
}) => (
	<>
		<span className="ds-full">{full}</span>
		<span className="ds-brief">{brief}</span>
	</>
);

// A part of a row that has no short form and goes away on a narrow screen, such as the conference beside a team
export const WideOnly = ({ children }: { children: ReactNode }) => (
	<span className="ds-full">{children}</span>
);
