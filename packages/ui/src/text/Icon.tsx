import type { ReactNode } from "react";
import { GLYPH_SIZE, GLYPHS, type GlyphName } from "./glyphs.ts";

// Interface verbs such as sort, close or compare use one stroke style on a 16 unit grid. Places and football domains use the franchise glyphs. Play glyphs from the match center sheet live in PlayIcon
const PATHS = {
	transactions: (
		<path d="M3 5h9.5M10 2.5 12.5 5 10 7.5M13 11H3.5M6 8.5 3.5 11 6 13.5" />
	),
	settings: (
		<>
			<circle cx="8" cy="8" r="2" />
			<path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05" />
		</>
	),
	collapse: (
		<>
			<rect x="2.5" y="3" width="11" height="10" rx="1.5" />
			<path d="M6.5 3v10M10.5 6.5 9 8l1.5 1.5" />
		</>
	),
	menu: <path d="M2.5 4.5h11M2.5 8h7.5M2.5 11.5h11" />,
	inbox: (
		<path d="M2.5 9.5 4.25 3.5h7.5l1.75 6v3h-11zM2.5 9.5h3.25a2.25 2.25 0 0 0 4.5 0h3.25" />
	),
	more: <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" strokeWidth={2.25} />,
	search: (
		<>
			<circle cx="7" cy="7" r="4.25" />
			<path d="m10.25 10.25 3.25 3.25" />
		</>
	),
	news: (
		<path d="M2.75 3.5h8v8.5a1 1 0 0 0 1 1H3.75a1 1 0 0 1-1-1zM10.75 6.5h2.5V12a1 1 0 0 1-2 0M5 6h3.5M5 8.5h3.5M5 11h2" />
	),
	account: (
		<>
			<circle cx="8" cy="5.75" r="2.75" />
			<path d="M2.75 14c.4-2.7 2.6-4.25 5.25-4.25S12.85 11.3 13.25 14" />
		</>
	),
	chevronDown: <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />,
	chevronUp: <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />,
	chevronRight: <path d="m6.5 4.5 3.5 3.5-3.5 3.5" />,
	chevronLeft: <path d="m9.5 4.5-3.5 3.5 3.5 3.5" />,
	arrowUp: <path d="M8 13V3M4.5 6.5 8 3l3.5 3.5" />,
	arrowDown: <path d="M8 3v10M4.5 9.5 8 13l3.5-3.5" />,
	close: <path d="m4 4 8 8M12 4l-8 8" />,
	check: <path d="m3.5 8.5 3 3 6-7" />,
	plus: <path d="M8 3.5v9M3.5 8h9" />,
	minus: <path d="M3.5 8h9" />,
	info: (
		<>
			<circle cx="8" cy="8" r="6" />
			<path d="M8 7.25v4M8 4.75v.5" />
		</>
	),
	selector: <path d="m5.5 6 2.5-2.5L10.5 6M5.5 10l2.5 2.5 2.5-2.5" />,
	arrowRight: <path d="M3 8h10M9.5 4.5 13 8l-3.5 3.5" />,
	steady: <path d="M3 8h10" />,
	star: (
		<path d="m8 2.25 1.75 3.6 3.95.55-2.85 2.8.7 3.95L8 11.3l-3.55 1.85.7-3.95L2.3 6.4l3.95-.55z" />
	),
	starFilled: (
		<path
			fill="currentColor"
			d="m8 2.25 1.75 3.6 3.95.55-2.85 2.8.7 3.95L8 11.3l-3.55 1.85.7-3.95L2.3 6.4l3.95-.55z"
		/>
	),
	compare: <path d="M2.5 3.5h4v9h-4zM9.5 3.5h4v9h-4z" />,
	alert: (
		<>
			<circle cx="8" cy="8" r="5.75" />
			<path d="M8 5v3.5M8 10.75v.01" />
		</>
	),
	injury: <path d="M6.5 2.5h3v4h4v3h-4v4h-3v-4h-4v-3h4z" />,
	lock: (
		<>
			<rect x="3.5" y="7" width="9" height="6.5" rx="1.25" />
			<path d="M5.5 7V5.25a2.5 2.5 0 0 1 5 0V7" />
		</>
	),
	release: (
		<>
			<circle cx="6.5" cy="5.75" r="2.75" />
			<path d="M1.5 14c.4-2.7 2.4-4.25 5-4.25 1.1 0 2.1.3 2.9.8M10.5 12h4" />
		</>
	),
	expand: <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />,
	shrink: <path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5" />,
	moon: <path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z" />,
	edit: <path d="M10.25 2.75 13.25 5.75 6 13H3v-3zM8.75 4.25l3 3" />,
	copy: (
		<>
			<rect x="5.5" y="5.5" width="8" height="8" rx="1.25" />
			<path d="M3 10.5V3.75C3 3.3 3.3 3 3.75 3h6.75" />
		</>
	),
	import: <path d="M8 2.5V10M5 7l3 3 3-3M2.75 10.5v2.75h10.5V10.5" />,
	export: <path d="M8 10V2.5M5 5.5l3-3 3 3M2.75 10.5v2.75h10.5V10.5" />,
	trash: (
		<path d="M2.75 4.5h10.5M6.25 4.5V2.75h3.5V4.5M4.25 4.5l.6 8.75h6.3l.6-8.75M6.75 7v3.75M9.25 7v3.75" />
	),
	eraser: (
		<path d="m9.5 2.75 3.75 3.75-6.5 6.5H4l-1.75-1.75zM6 6.25l3.75 3.75M7.5 13h6" />
	),
	sort: (
		<path d="M5 13V3M2.75 5.25 5 3l2.25 2.25M11 3v10M8.75 10.75 11 13l2.25-2.25" />
	),
	sortAll: (
		<path d="M2.5 4h6.5M2.5 8h4.5M2.5 12h2.5M12 3v10M9.75 10.75 12 13l2.25-2.25" />
	),
	cycle: <path d="M13 8a5 5 0 1 1-1.46-3.54M13 2.75v2.75h-2.75" />,
	equal: <path d="M3.5 6h9M3.5 10h9" />,
	undo: <path d="M5.5 3.5 2.75 6.25 5.5 9M3 6.25h6.25a3.5 3.5 0 0 1 0 7H6" />,
	play: <path d="M5 3.5v9l7.5-4.5z" />,
	pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
	step: <path d="M3.5 3.5v9l6.5-4.5zM12.5 3.5v9" />,
	fastForward: <path d="M2 3.5v9l5.75-4.5zM8.25 3.5v9L14 8z" />,
	sun: (
		<>
			<circle cx="8" cy="8" r="3" />
			<path d="M8 1.25v1M8 13.75v1M1.25 8h1M13.75 8h1M3.2 3.2l.7.7M12.1 12.1l.7.7M3.2 12.8l.7-.7M12.1 3.9l.7-.7" />
		</>
	),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS | GlyphName;

const isGlyph = (name: IconName): name is GlyphName => name in GLYPHS;

const GLYPH_FLIP = `translate(0 ${GLYPH_SIZE}) scale(1 -1)`;

// An icon beside the words it stands for, so the meaning never rests on the glyph alone
export const IconText = ({
	icon,
	children,
}: {
	icon: IconName;
	children: ReactNode;
}) => (
	<span className="ds-icon-text">
		<Icon name={icon} />
		{children}
	</span>
);

// A state shown as a glyph only, for marks next to a name. The label is read aloud and shown on hover
export const StateMark = ({
	icon,
	label,
}: {
	icon: IconName;
	label: string;
}) => (
	<span className="ds-state-mark" title={label}>
		<Icon name={icon} label={label} />
	</span>
);

export const Icon = ({ name, label }: { name: IconName; label?: string }) => {
	const glyph = isGlyph(name);
	return (
		<svg
			className={glyph ? "ds-icon ds-glyph" : "ds-icon"}
			viewBox={glyph ? `0 0 ${GLYPH_SIZE} ${GLYPH_SIZE}` : "0 0 16 16"}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
		>
			{glyph ? (
				<path transform={GLYPH_FLIP} fillRule="evenodd" d={GLYPHS[name]} />
			) : (
				PATHS[name]
			)}
		</svg>
	);
};
