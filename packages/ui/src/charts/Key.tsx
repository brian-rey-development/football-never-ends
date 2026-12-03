import type { CSSProperties, ReactNode } from "react";

export type SwatchKind =
	| "line"
	| "dashed"
	| "dotted"
	| "band"
	| "dot"
	| "ring"
	| "square"
	| "tick"
	| "cross"
	| "diamond";

const KIND_CLASS: Record<SwatchKind, string> = {
	line: "ds-sw-line",
	dashed: "ds-sw-dashed",
	dotted: "ds-sw-dotted",
	band: "ds-sw-band",
	dot: "ds-sw-dot",
	ring: "ds-sw-ring",
	square: "ds-sw-square",
	tick: "ds-sw-tick",
	cross: "ds-sw-cross",
	diamond: "ds-sw-diamond",
};

// Every chart's reading key: plain words beside a swatch that matches the mark. Colors are tokens or team variables
export const KeyItem = ({
	kind,
	color,
	children,
}: {
	kind: SwatchKind;
	color?: string;
	children: ReactNode;
}) => (
	<span className="ds-key-item">
		<i
			className={KIND_CLASS[kind]}
			style={color ? ({ "--ds-sw": color } as CSSProperties) : undefined}
			aria-hidden="true"
		/>
		{children}
	</span>
);

export const Key = ({ children }: { children: ReactNode }) => (
	<div className="ds-key">{children}</div>
);
