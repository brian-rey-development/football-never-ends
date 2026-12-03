import type { ReactNode } from "react";

// States the fact when a block has nothing to show, in glossary terms and without a closing period
export const EmptyState = ({ children }: { children: ReactNode }) => (
	<p className="ds-empty">{children}</p>
);

export type TagTone = "neutral" | "alert" | "live";

const TONE_CLASS: Record<TagTone, string> = {
	neutral: "ds-tag",
	alert: "ds-tag ds-tag-alert",
	live: "ds-tag ds-tag-live",
};

// Marks an exceptional condition only: injured, expiring, live. Most rows carry none
export const Tag = ({
	tone = "neutral",
	children,
}: {
	tone?: TagTone;
	children: ReactNode;
}) => <span className={TONE_CLASS[tone]}>{children}</span>;
