import clsx from "clsx";
import type { ReactNode } from "react";
import type { MatchSide } from "../match/MatchParts.tsx";

type MatchSurfaceProps = {
	kind: "broadcast" | "snapshot";
	side?: MatchSide;
	label?: string;
	children: ReactNode;
};

const surfaceClass = (kind: MatchSurfaceProps["kind"], side?: MatchSide) =>
	clsx("mc-surface", `mc-${kind}`, side !== undefined && `t${side}`);

// A raised block of the match center that is not a panel, either the field with its controls or the headline numbers of one team
export const MatchSurface = ({
	kind,
	side,
	label,
	children,
}: MatchSurfaceProps) => (
	<section className={surfaceClass(kind, side)} aria-label={label}>
		{children}
	</section>
);
