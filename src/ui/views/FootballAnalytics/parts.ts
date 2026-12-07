import type { ReactNode } from "react";
import type { FootballAnalytics } from "@fne/football";

// What a tab hands to the screen's one analytics layout: the controls that pick its measure, its chart, and the tables under it
type TabParts = {
	controls?: ReactNode;
	chart: ReactNode;
	body?: ReactNode;
};

export type Frame = (parts: TabParts) => ReactNode;

export type TabProps<T> = { data: FootballAnalytics; tab: T; frame: Frame };
