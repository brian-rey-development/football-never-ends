import clsx from "clsx";
import type { ReactNode } from "react";

export type StripMark =
	| { kind: "link"; href: string; content: ReactNode }
	| {
			kind: "pick";
			label: string;
			selected: boolean;
			next: boolean;
			onPick: () => void;
	  };

export type StripSlot =
	| { key: string | number; kind: "event"; content: ReactNode }
	| {
			key: string | number;
			kind: "game";
			top: ReactNode;
			bottom: ReactNode;
			title: string;
			mark: StripMark;
	  };

const Mark = ({ mark }: { mark: StripMark }) =>
	mark.kind === "link" ? (
		<a className="ds-season-mark ds-season-done" href={mark.href}>
			{mark.content}
		</a>
	) : (
		<button
			type="button"
			className={clsx(
				"ds-season-mark",
				mark.next && "ds-season-next",
				mark.selected && "ds-season-selected",
			)}
			aria-label={mark.label}
			aria-pressed={mark.selected}
			onClick={mark.onPick}
		/>
	);

const Slot = ({ slot }: { slot: StripSlot }) =>
	slot.kind === "event" ? (
		<li className="ds-season-event">{slot.content}</li>
	) : (
		<li title={slot.title}>
			<span className="ds-season-top">{slot.top}</span>
			<Mark mark={slot.mark} />
			<span className="ds-season-bottom">{slot.bottom}</span>
		</li>
	);

// A season on one line, one cell per game with its week above and its opponent below. A played game is a link to its result, an upcoming one a button that picks it, and an event such as the trade deadline sits between the games
export const SeasonStrip = ({
	slots,
	label,
}: {
	slots: StripSlot[];
	label: string;
}) => (
	<ol className="ds-season" aria-label={label}>
		{slots.map((slot) => (
			<Slot key={slot.key} slot={slot} />
		))}
	</ol>
);
