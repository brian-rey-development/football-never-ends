import type { MouseEvent } from "react";
import { copy, fill } from "../../copy.ts";
import { previousPage, type TrailPage } from "../../util/backTrail.ts";
import { sidebarLabel } from "./LeagueNav.tsx";
import { Icon, TextLink } from "@fne/ui";

const leaguePrefix = (path: string) => /^\/l\/\d+/.exec(path)?.[0];

// Back goes where the browser's back button would, and only when that is a page of this league
const backTarget = (): TrailPage | undefined => {
	const prev = previousPage();
	if (!prev || leaguePrefix(prev.path) !== leaguePrefix(location.pathname)) {
		return undefined;
	}
	const title = sidebarLabel(new URL(prev.path, location.origin).pathname);
	return { path: prev.path, title: title ?? prev.title };
};

const goBack = (event: MouseEvent) => {
	event.preventDefault();
	window.history.back();
};

const BackAnchor = ({ target }: { target: TrailPage }) => (
	<TextLink
		href={target.path}
		aria-label={fill(copy.nav.backLink.backTo, { title: target.title })}
		onClick={goBack}
	>
		<Icon name="chevronLeft" />
		{target.title}
	</TextLink>
);

// Opened fresh, as in a new tab, a page has nowhere to go back to, and the sidebar already links the overview
export const backLinkFor = (inLeague: boolean) => {
	if (!inLeague || sidebarLabel(location.pathname) !== undefined) {
		return null;
	}
	const target = backTarget();
	return target ? <BackAnchor target={target} /> : null;
};
