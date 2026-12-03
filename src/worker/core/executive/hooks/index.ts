import { advanceDay } from "./advanceDay.ts";
import { onTradeDeadline } from "./onDeadline.ts";
import { onSeasonEnd } from "./onSeasonEnd.ts";
import { runSeasonReview } from "../gm/seasonReview.ts";
import { onDraftComplete } from "./onDraft.ts";
import { onTradeRejected } from "./onRejected.ts";
import { onSigning } from "./onSigning.ts";
import { onTradeCompleted, onTradeUndone } from "./onTrade.ts";
import { safely } from "./safely.ts";

export const executiveHooks = {
	onTradeCompleted,
	onTradeUndone,
	onTradeRejected,
	onSigning,
	onDraftComplete,
	onSeasonEnd,
	onSeasonReview: runSeasonReview,
	onTradeDeadline,
	advanceDay,
};

type Hooks = typeof executiveHooks;
export type HookName = keyof Hooks;
type HookArgs = { [Name in HookName]: Parameters<Hooks[Name]> };

const hooks: { [Name in HookName]: (...args: HookArgs[Name]) => unknown } =
	executiveHooks;

const HOOK_LABELS: Record<HookName, string> = {
	onTradeCompleted: "trade quote",
	onTradeUndone: "trade undo",
	onTradeRejected: "rejected offer",
	onSigning: "signing quote",
	onDraftComplete: "draft night",
	onSeasonEnd: "season end quote",
	onSeasonReview: "season review",
	onTradeDeadline: "trade deadline",
	advanceDay: "executive day",
};

// A season review that stops halfway leaves some turnovers applied and others not, so the phase change must see it fail instead of playing on.
const FAILS_THE_CALLER: ReadonlySet<HookName> = new Set(["onSeasonReview"]);

// The one way the engine calls an executive hook. A hook that fails is logged and never reaches the game, which plays on as if the executives were off, except the ones that must not fail silently.
export const runHook = async <Name extends HookName>(
	name: Name,
	...args: HookArgs[Name]
) => {
	const run = () => hooks[name](...args);
	if (FAILS_THE_CALLER.has(name)) {
		await run();
		return;
	}
	await safely(HOOK_LABELS[name], run);
};
