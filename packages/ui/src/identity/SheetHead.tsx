import type { ReactNode } from "react";
import { Pairs, type PairRows } from "../text/Pairs.tsx";

// Who a side sheet is about: a portrait, the name, its labeled facts and one notice such as an injury. The sheet's actions sit in its bar, never here
type SheetHeadProps = {
	media?: ReactNode;
	context?: ReactNode;
	title: ReactNode;
	facts?: PairRows;
	notice?: ReactNode;
};

export const SheetHead = ({
	media,
	context,
	title,
	facts,
	notice,
}: SheetHeadProps) => (
	<header className="ds-sheet-head-grid">
		{media ? <div className="ds-sheet-head-media">{media}</div> : null}
		<div className="ds-sheet-head-id">
			{context ? <p className="ds-sheet-head-context">{context}</p> : null}
			<h2 className="ds-sheet-head-title">{title}</h2>
			{facts && facts.length > 0 ? <Pairs rows={facts} /> : null}
			{notice ? <p className="ds-sheet-head-notice">{notice}</p> : null}
		</div>
	</header>
);
