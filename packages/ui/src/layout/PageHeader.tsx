import {
	createContext,
	use,
	useContext,
	useEffect,
	type ReactNode,
} from "react";
import { Pairs, type PairRows } from "../text/Pairs.tsx";

// The app fills this with a link back to the previous page on pages the sidebar has no link for, so every header gets it without each view asking
export const HeaderBackContext = createContext<ReactNode>(null);

// Sits above the header card, outside it, so the card opens with the page's own title
export const HeaderBack = () => {
	const back = useContext(HeaderBackContext);
	return back ? <nav className="ds-crumb">{back}</nav> : null;
};

// What turns a header's title into the browser tab's title and the label of the back link that returns here, so a screen states its title once, in its header. page names the history entry, since two pages of one view, such as two teams' stats, share a title and each needs its own label
export type PageTitleReporter = {
	page: () => string;
	report: (title: string) => void;
};

export const PageTitleContext = createContext<PageTitleReporter | undefined>(
	undefined,
);

export const usePageTitle = (title: string) => {
	const reporter = use(PageTitleContext);
	const page = reporter?.page();
	useEffect(() => {
		reporter?.report(title);
	}, [reporter, page, title]);
};

type PageHeaderProps = {
	title: string;
	meta?: ReactNode;
	facts?: PairRows;
	actions?: ReactNode;
};

const PageHead = ({ title, meta, facts, actions }: PageHeaderProps) => (
	<header className="ds-pagehead">
		<div>
			<h1 className="ds-pagehead-title">{title}</h1>
			{meta ? <p className="ds-pagehead-meta">{meta}</p> : null}
			{facts && facts.length > 0 ? <Pairs rows={facts} /> : null}
		</div>
		{actions ? <div className="ds-entity-actions">{actions}</div> : null}
	</header>
);

// The page title row for list and settings pages, which have no identity block. Actions hold the team and season selectors first, then the buttons
export const PageHeader = (props: PageHeaderProps) => {
	usePageTitle(props.title);
	return (
		<>
			<HeaderBack />
			<PageHead {...props} />
		</>
	);
};
