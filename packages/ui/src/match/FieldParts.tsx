import type { ReactNode } from "react";

// The field drawing of the live game with its key under it, which holds the KeyItems that name each mark
export const FieldFrame = ({
	legend,
	children,
}: {
	legend: ReactNode;
	children: ReactNode;
}) => (
	<div className="mc-field">
		{children}
		<div className="mc-field-key">
			<span className="ds-key">{legend}</span>
		</div>
	</div>
);

// The defensive fronts a team showed, one row for each with its diagram and its numbers
export const FrontList = ({ children }: { children: ReactNode }) => (
	<ul className="mc-fronts">{children}</ul>
);

type FieldLogoProps = { href: string; x: number; y: number; size: number };

// The home team's logo painted at midfield of the field drawing, faint under the players
export const FieldLogo = ({ href, x, y, size }: FieldLogoProps) => (
	<image
		className="logo"
		href={href}
		x={x}
		y={y}
		width={size}
		height={size}
		preserveAspectRatio="xMidYMid meet"
	/>
);
