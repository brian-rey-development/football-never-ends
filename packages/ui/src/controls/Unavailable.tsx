import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";
import { uiStrings } from "../host.ts";
import { Bubble, useTip } from "../text/bubble.tsx";

// The screen that lifts the block, such as the cap page for an offer the cap does not allow
export type Fix = { href: string; label: string };

export type Reason = string | { text: string; fix: Fix };

// A button never sits disabled without saying why, so the type asks for the reason whenever disabled can be true
export type Availability = { busy?: boolean } & (
	| { disabled?: false; reason?: undefined }
	| { disabled: boolean; reason: Reason }
);

type NativeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled">;

const swallow = (event: MouseEvent<HTMLButtonElement>) => {
	event.preventDefault();
	event.stopPropagation();
};

const reasonText = (reason: Reason) =>
	typeof reason === "string" ? reason : reason.text;

// aria-disabled instead of disabled keeps the button focusable and hoverable, so a keyboard or mouse user can still reach the reason
const Blocked = ({
	why,
	busy,
	children,
	...native
}: NativeProps & { why: ReactNode; busy?: boolean }) => {
	const { id, pos, handlers } = useTip();
	return (
		<>
			<button
				{...native}
				{...handlers}
				aria-disabled="true"
				aria-busy={busy || undefined}
				onClick={swallow}
			>
				{children}
			</button>
			<Bubble id={id} pos={pos} text={why} />
		</>
	);
};

export const UnavailableButton = ({
	reason,
	...native
}: NativeProps & { reason: Reason }) =>
	typeof reason === "string" ? (
		<Blocked {...native} why={reason} />
	) : (
		<span className="ds-unavailable">
			<Blocked {...native} why={reasonText(reason)} />
			<a className="ds-link" href={reason.fix.href}>
				{reason.fix.label}
			</a>
		</span>
	);

export const BusyButton = (native: NativeProps) => (
	<Blocked {...native} why={uiStrings().button.busy} busy />
);
