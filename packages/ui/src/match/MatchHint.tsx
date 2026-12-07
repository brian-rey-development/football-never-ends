import clsx from "clsx";
import { useId, useState, type ReactNode } from "react";

const EDGE = 150;
const ICON_SIZE = 14;

type Pos = { x: number; y: number };

const place = (el: Element): Pos => {
	const r = el.getBoundingClientRect();
	const x = Math.min(
		Math.max(r.left + r.width / 2, EDGE),
		window.innerWidth - EDGE,
	);
	return { x, y: r.top };
};

const useTip = () => {
	const [pos, setPos] = useState<Pos | undefined>();
	return {
		pos,
		show: (e: { currentTarget: Element }) => setPos(place(e.currentTarget)),
		hide: () => setPos(undefined),
	};
};

type TipProps = { id: string; pos: Pos | undefined; text: string };

const HintTip = ({ id, pos, text }: TipProps) => (
	<span
		role="tooltip"
		id={id}
		className={clsx("mc-tip", pos && "on")}
		style={pos ? { left: pos.x, top: pos.y } : undefined}
	>
		{text}
	</span>
);

type TermProps = { children: ReactNode; tip: string };

// A word with a dotted underline that explains itself on hover or focus. The tip is fixed to the viewport, because tables scroll inside overflow containers that would clip a positioned one
export const MatchTerm = ({ children, tip }: TermProps) => {
	const id = useId();
	const { pos, show, hide } = useTip();
	return (
		<span className="mc-term">
			<button
				type="button"
				aria-describedby={id}
				onMouseEnter={show}
				onMouseLeave={hide}
				onFocus={show}
				onBlur={hide}
			>
				{children}
			</button>
			<HintTip id={id} pos={pos} text={tip} />
		</span>
	);
};

const InfoIcon = () => (
	<svg viewBox="0 0 16 16" width={ICON_SIZE} height={ICON_SIZE} aria-hidden>
		<circle cx="8" cy="8" r="6.6" />
		<path d="M8 7.2v4M8 4.9v.1" />
	</svg>
);

type InfoProps = { tip: string; ariaLabel: string };

// A small round info mark that explains a heading on hover or focus, named for screen readers by ariaLabel
export const MatchInfo = ({ tip, ariaLabel }: InfoProps) => {
	const id = useId();
	const { pos, show, hide } = useTip();
	return (
		<span className="mc-info">
			<button
				type="button"
				aria-label={ariaLabel}
				aria-describedby={id}
				onMouseEnter={show}
				onMouseLeave={hide}
				onFocus={show}
				onBlur={hide}
			>
				<InfoIcon />
			</button>
			<HintTip id={id} pos={pos} text={tip} />
		</span>
	);
};
