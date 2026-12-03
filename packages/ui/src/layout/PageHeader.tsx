import { createContext, useContext, type ReactNode } from "react";
import { Pairs, type PairRows } from "../text/Pairs.tsx";

// The app fills this with a link back to the previous page on pages the sidebar has no link for, so every header gets it without each view asking
export const HeaderBackContext = createContext<ReactNode>(null);

// Sits above the header card, outside it, so the card opens with the page's own title
export const HeaderBack = () => {
	const back = useContext(HeaderBackContext);
	return back ? <nav className="ds-crumb">{back}</nav> : null;
};

type PageHeaderProps = {
	title: string;
	meta?: ReactNode;
	facts?: PairRows;
	actions?: ReactNode;
};

// The page title row for list and settings pages, which have no identity block
export const PageHeader = ({
	title,
	meta,
	facts,
	actions,
}: PageHeaderProps) => (
	<>
		<HeaderBack />
		<header className="ds-pagehead">
			<div>
				<h1 className="ds-pagehead-title">{title}</h1>
				{meta ? <p className="ds-pagehead-meta">{meta}</p> : null}
				{facts && facts.length > 0 ? <Pairs rows={facts} /> : null}
			</div>
			{actions ? <div className="ds-entity-actions">{actions}</div> : null}
		</header>
	</>
);
