import { LazyMotion } from "framer-motion";
import { memo, useEffect, useMemo, type ReactNode } from "react";
import { useLocal } from "../../util/local.ts";
import { CommandPalette } from "../CommandPalette/index.tsx";
import { MultiTeamMenu } from "./MultiTeamMenu.tsx";
import { NavBar } from "./NavBar.tsx";
import { Notifications } from "./Notifications.tsx";
import { SideBar } from "./SideBar.tsx";
import { TitleBar } from "./TitleBar.tsx";
import { useViewData } from "../../util/viewManager.tsx";
import { ErrorBoundary } from "../ErrorBoundary.tsx";
import { HeaderBackContext, PageTitleContext } from "@fne/ui";
import { PageLoading } from "@fne/ui";
import { backLinkFor } from "./BackLink.tsx";
import { usePageTitleReporter } from "./pageTitle.ts";

const loadFramerMotionFeatures = () =>
	import("../../util/framerMotionFeatures.ts").then((res) => res.default);

const minHeight100 = {
	minHeight: "100%",
};

const minWidth0 = {
	// Fix for responsive table not being triggered by flexbox limits https://stackoverflow.com/a/36247448/786644
	minWidth: 0,
};

type KeepPreviousRenderWhileUpdatingProps = {
	children: ReactNode;
	updating: boolean;
};
const KeepPreviousRenderWhileUpdating = memo(
	(props: KeepPreviousRenderWhileUpdatingProps) => {
		return props.children;
	},
	(
		prevProps: KeepPreviousRenderWhileUpdatingProps,
		nextProps: KeepPreviousRenderWhileUpdatingProps,
	) => {
		// No point in rendering while updating contents
		return nextProps.updating;
	},
);

export const Controller = () => {
	const state = useViewData();

	const { focusMode, popup } = useLocal(["focusMode", "popup"]);

	useEffect(() => {
		if (popup) {
			document.body.style.paddingTop = "8px";
			const css = document.createElement("style");
			css.innerHTML = ".new_window { display: none }";
			document.body.append(css);
		}
	}, [popup]);

	// The fixed top bar is gone in focus mode, so the body drops the offset it keeps for it
	useEffect(() => {
		if (!focusMode) {
			return;
		}
		const previousPadding = document.body.style.paddingTop;
		document.body.style.paddingTop = "0";
		document.body.classList.add("focus-mode");
		return () => {
			document.body.style.paddingTop = previousPadding;
			document.body.classList.remove("focus-mode");
		};
	}, [focusMode]);

	const {
		Component,
		data,
		idLoading,
		idLoaded,
		inLeague,
		loading: updating,
		scrollToTopCount,
	} = state;

	// Optimistically use idLoading before it renders, for UI responsiveness in the sidebar
	const sidebarPageID = idLoading ?? idLoaded;

	// Worked out when a load lands rather than on every render, since while the next page loads the old one stays on screen and the history already points past it
	const back = useMemo(
		() => backLinkFor(inLeague),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- a new page or new data marks when a load lands
		[idLoaded, inLeague, data],
	);

	const reportTitle = usePageTitleReporter();

	// Scroll to top each time a load says it should, see ViewManager.processUpdate
	useEffect(() => {
		if (scrollToTopCount > 0) {
			window.scrollTo(window.scrollX, 0);
		}
	}, [scrollToTopCount]);

	return (
		<LazyMotion strict features={loadFramerMotionFeatures}>
			{focusMode ? null : <NavBar updating={updating} />}
			<div className="h-100 d-flex">
				{focusMode ? null : <SideBar pageID={sidebarPageID} />}
				<div className="h-100 w-100 d-flex flex-column" style={minWidth0}>
					{focusMode ? null : <TitleBar back={back} />}
					<div className="container-fluid ds-view position-relative mt-2 flex-grow-1 h-100">
						<div className="d-flex" style={minHeight100}>
							<div className="w-100 d-flex flex-column" style={minWidth0}>
								<main id="actual-actual-content" className="clearfix">
									<PageTitleContext value={reportTitle}>
										<ErrorBoundary key={idLoaded}>
											{Component ? (
												<HeaderBackContext.Provider value={back}>
													<KeepPreviousRenderWhileUpdating updating={updating}>
														<Component {...data} />
													</KeepPreviousRenderWhileUpdating>
												</HeaderBackContext.Provider>
											) : (
												<PageLoading />
											)}
											{inLeague ? <MultiTeamMenu /> : null}
										</ErrorBoundary>
									</PageTitleContext>
								</main>
							</div>
						</div>
						<CommandPalette />
					</div>
				</div>
			</div>
			<Notifications />
		</LazyMotion>
	);
};
