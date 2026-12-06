import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";

export type NoticeTone = "info" | "warning" | "danger";

const TONE_CLASS: Record<NoticeTone, string> = {
	info: "ds-notice",
	warning: "ds-notice ds-notice-warning",
	danger: "ds-notice ds-notice-danger",
};

// A sentence that a form or tool owes the user before they act, such as what a button deletes. It is plain text with a mark, never a tinted box, and its words carry the warning so the color only repeats them
export const Notice = ({
	tone = "info",
	children,
}: {
	tone?: NoticeTone;
	children: ReactNode;
}) => (
	<p className={TONE_CLASS[tone]} role={tone === "info" ? undefined : "note"}>
		<Icon name={tone === "info" ? "info" : "alert"} />
		<span>{children}</span>
	</p>
);
