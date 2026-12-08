import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type ReactNode,
} from "react";

const SLACK_PX = 4;

const useMoreBelow = (shown: string) => {
	const ref = useRef<HTMLDivElement>(null);
	const [more, setMore] = useState(false);
	const check = useCallback(() => {
		const list = ref.current;
		if (list) {
			const seen = list.scrollTop + list.clientHeight;
			setMore(seen < list.scrollHeight - SLACK_PX);
		}
	}, []);
	useEffect(() => {
		const list = ref.current;
		if (!list) {
			return undefined;
		}
		list.scrollTop = 0;
		const observer = new ResizeObserver(check);
		observer.observe(list);
		check();
		return () => observer.disconnect();
	}, [shown, check]);
	const down = () =>
		ref.current?.scrollBy({
			top: ref.current.clientHeight,
			behavior: "smooth",
		});
	return { ref, more, check, down };
};

type Head = {
	title: string;
	clock: number;
	clockLabel: string;
	urgent: boolean;
};

type HeadProps = Head & {
	logo: string | undefined;
	kicker: string;
	tabs: ReactNode;
	footer: ReactNode;
};

const CallHead = ({
	logo,
	kicker,
	title,
	tabs,
	footer,
	clock,
	clockLabel,
	urgent,
}: HeadProps) => (
	<header>
		<div className="mc-call-stake">
			{logo ? <img src={logo} alt="" /> : null}
			<span>
				<small>{kicker}</small>
				<strong>{title}</strong>
			</span>
		</div>
		{tabs}
		<div className="mc-call-end">
			{footer}
			<span
				className={urgent ? "mc-call-clock urgent" : "mc-call-clock"}
				aria-label={clockLabel}
			>
				{clock}
			</span>
		</div>
	</header>
);

const CardList = ({
	shown,
	moreLabel,
	children,
}: {
	shown: string;
	moreLabel: string;
	children: ReactNode;
}) => {
	const { ref, more, check, down } = useMoreBelow(shown);
	return (
		<>
			<div className="mc-call-cards" ref={ref} onScroll={check}>
				{children}
			</div>
			{more ? (
				<button type="button" className="mc-call-more" onClick={down}>
					{moreLabel}
				</button>
			) : null}
		</>
	);
};

// The screen a coach calls a play from: what is at stake and the play clock above, the cards under them
export const PlayCallScreen = ({
	label,
	shown,
	moreLabel,
	children,
	...head
}: HeadProps & {
	label: string;
	// Names the set of cards shown, so a new set starts from its top
	shown: string;
	moreLabel: string;
	children: ReactNode;
}) => (
	<section className="mc-call" aria-label={label}>
		<CallHead {...head} />
		<CardList shown={shown} moreLabel={moreLabel}>
			{children}
		</CardList>
	</section>
);

export const PlayCardButton = ({
	hotkey,
	name,
	note,
	art,
	busy,
	onClick,
}: {
	hotkey: number | undefined;
	name: string;
	note: string;
	art?: ReactNode;
	busy: boolean;
	onClick: () => void;
}) => (
	<button
		type="button"
		className="mc-card"
		aria-busy={busy}
		onClick={busy ? undefined : onClick}
	>
		{art}
		<span className="mc-card-name">
			{hotkey === undefined ? null : <kbd aria-hidden>{hotkey}</kbd>}
			<b>{name}</b>
			<small>{note}</small>
		</span>
	</button>
);
