import { useId, useState, type ReactNode } from "react";
import { copy, fill } from "../../copy.ts";

// Tables scroll inside overflow containers, so the tooltip is fixed to the viewport instead of positioned inside them
const EDGE = 150;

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

const Tip = ({
	id,
	pos,
	text,
}: {
	id: string;
	pos: Pos | undefined;
	text: string;
}) => (
	<span
		role="tooltip"
		id={id}
		className={`mc-tip${pos ? " on" : ""}`}
		style={pos ? { left: pos.x, top: pos.y } : undefined}
	>
		{text}
	</span>
);

export const Term = ({
	children,
	tip,
}: {
	children: ReactNode;
	tip: string;
}) => {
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
			<Tip id={id} pos={pos} text={tip} />
		</span>
	);
};

export const Info = ({ tip, label }: { tip: string; label: string }) => {
	const id = useId();
	const { pos, show, hide } = useTip();
	return (
		<span className="mc-info">
			<button
				type="button"
				aria-label={fill(copy.liveGame.hint.about, {
					label: label.toLowerCase(),
				})}
				aria-describedby={id}
				onMouseEnter={show}
				onMouseLeave={hide}
				onFocus={show}
				onBlur={hide}
			>
				<svg viewBox="0 0 16 16" width={14} height={14} aria-hidden>
					<circle cx="8" cy="8" r="6.6" />
					<path d="M8 7.2v4M8 4.9v.1" />
				</svg>
			</button>
			<Tip id={id} pos={pos} text={tip} />
		</span>
	);
};
