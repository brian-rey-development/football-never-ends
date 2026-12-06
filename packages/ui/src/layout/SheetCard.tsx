import type { ReactNode } from "react";
import { Text } from "../text/Text.tsx";

// A player or team opened in a side sheet: a face and name on top, figures in grids under it, and the actions last
export const SheetCard = ({ children }: { children: ReactNode }) => (
	<div className="ds-scard">{children}</div>
);

type SheetCardHeadProps = {
	face: ReactNode;
	title: ReactNode;
	sub?: ReactNode;
	alert?: ReactNode;
};

export const SheetCardHead = ({
	face,
	title,
	sub,
	alert,
}: SheetCardHeadProps) => (
	<div className="ds-scard-head">
		<div className="ds-scard-face">{face}</div>
		<div className="ds-scard-id">
			<h2 className="ds-scard-name">{title}</h2>
			{sub ? <p className="ds-scard-sub">{sub}</p> : null}
			{alert ? (
				<Text tone="loss" as="p" className="ds-scard-alert">
					{alert}
				</Text>
			) : null}
		</div>
	</div>
);

export const SheetCardActions = ({ children }: { children: ReactNode }) => (
	<div className="ds-scard-actions">{children}</div>
);
