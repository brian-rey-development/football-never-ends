import { MOOD_TRAITS } from "../../../common/constants.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { roleSpan, type RosterSlot } from "@fne/football";
import type { Range } from "@fne/kernel";
import {
	Button,
	IconButton,
	Menu,
	SectionHeading,
	SheetHead,
	SideSheet,
	Stack,
	StatGrid,
	Text,
	TextLink,
	type DetailPair,
	type MenuItem,
	type StatItem,
} from "@fne/ui";
import {
	RoleTrack,
	UNKNOWN_POT_TITLE,
} from "../../components/ScoutedRange.tsx";
import { money, moneySigned } from "../../components/domain/money.ts";
import { copy, fill } from "../../copy.ts";
import { roleText } from "../../util/gradeText.ts";
import { helpers } from "../../util/helpers.ts";
import {
	availability,
	compareItem,
	negotiateBlock,
	reportItem,
	sign,
	signBlock,
	watchItem,
	type Block,
	type MarketActionContext,
} from "./actions.ts";
import { canAfford } from "./model.ts";

const S = copy.market.sheet;

// Sign is a new contract with a free agent, resign keeps a player already on the roster, and view only informs, as the upcoming class does
type SheetMode = "sign" | "resign" | "view";

// The user's cap space in thousands and open roster spots, or his projected cap space when the sheet shows a later season
type SheetCap = {
	space: number;
	noCap: boolean;
	spots?: number;
	projected?: boolean;
};

type SheetProps = {
	player: MarketPlayer | undefined;
	positions: readonly RosterSlot[];
	cap: SheetCap;
	mode: SheetMode;
	ctx: MarketActionContext;
	release?: (p: MarketPlayer) => Promise<unknown>;
	onClose: () => void;
};

const capLabels = (cap: SheetCap, mode: SheetMode) => ({
	now: cap.projected ? S.capProjected : S.capNow,
	after: cap.projected
		? S.capProjectedAfter
		: mode === "resign"
			? S.capAfterResign
			: S.capAfter,
});

const afterNote = (
	after: number,
	covered: boolean,
	ctx: MarketActionContext,
) => {
	if (after >= 0) {
		return undefined;
	}
	if (!covered) {
		return fill(S.shortBy, { amount: money(-after) });
	}
	return ctx.rules.noCap ? S.overCapAllowed : S.minimumContract;
};

// A new signing says Sign and a player already under contract says Re-sign, except a drafted rookie, who is signed for the first time
const verbOf = (p: MarketPlayer, mode: SheetMode) =>
	mode === "resign" && !p.rookie
		? copy.market.actions.resign
		: copy.market.actions.sign;

const spotItems = (cap: SheetCap, mode: SheetMode): StatItem[] => {
	if (cap.spots === undefined) {
		return [];
	}
	const now = { label: S.spotsNow, value: cap.spots };
	if (mode !== "sign") {
		return [now];
	}
	return [
		now,
		{
			label: S.spotsAfter,
			value: Math.max(0, cap.spots - 1),
			note: cap.spots <= 0 ? S.noSpot : undefined,
		},
	];
};

const capItems = (
	p: MarketPlayer,
	cap: SheetCap,
	mode: SheetMode,
	ctx: MarketActionContext,
): StatItem[] => {
	const labels = capLabels(cap, mode);
	if (cap.noCap) {
		return [{ label: labels.now, value: S.noCap }, ...spotItems(cap, mode)];
	}
	const after = cap.space - p.asking;
	const covered = canAfford(p.asking, ctx.rules);
	return [
		{ label: labels.now, value: moneySigned(cap.space) },
		{
			label: labels.after,
			value: (
				<Text tone={after < 0 && !covered ? "worse" : undefined}>
					{moneySigned(after)}
				</Text>
			),
			note: afterNote(after, covered, ctx),
		},
		...spotItems(cap, mode),
	];
};

const BlockLine = ({ block }: { block: Block }) => (
	<Text tone="worse" as="p">
		{block.text}
		{block.fix ? (
			<>
				{" "}
				<TextLink href={block.fix.href}>{block.fix.label}</TextLink>
			</>
		) : null}
	</Text>
);

const RoleBlock = ({
	label,
	range,
	starterOvr,
	unknownTip,
}: {
	label: string;
	range: Range | undefined;
	starterOvr: number | undefined;
	unknownTip?: string;
}) => {
	const span =
		range && starterOvr !== undefined ? roleSpan(range, starterOvr) : undefined;
	return (
		<Stack gap="xs">
			<Text tone="sub">{label}</Text>
			{span ? (
				<>
					<strong>{roleText(span)}</strong>
					<RoleTrack span={span} />
				</>
			) : (
				<Text tone="muted" title={unknownTip}>
					{copy.scouting.notEvaluated}
				</Text>
			)}
		</Stack>
	);
};

const slotOf = (positions: readonly RosterSlot[], pos: string) =>
	positions.find((slot) => slot.pos === pos);

const depthItems = (slot: RosterSlot): StatItem[] => [
	{
		label: copy.terms.players.label,
		value: fill(S.depthValue, { count: slot.count, target: slot.target }),
		note: fill(S.depthStarters, { starters: slot.starters }),
	},
	...(slot.starterOvr === undefined
		? []
		: [
				{
					label: copy.terms.starterAverage.label,
					tip: copy.terms.starterAverage.tip,
					value: slot.starterOvr,
				},
			]),
];

const moodText = (p: MarketPlayer) => {
	if (!p.mood) {
		return undefined;
	}
	const traits = p.mood.traits.map((t) => MOOD_TRAITS[t]).join(", ");
	return {
		value: p.mood.willing ? copy.market.mood.willing : copy.market.mood.refuses,
		note: traits ? fill(S.traits, { traits }) : undefined,
	};
};

const contractItems = (p: MarketPlayer): StatItem[] => {
	const mood = moodText(p);
	return [
		{
			label: copy.market.columns.asking.label,
			value: money(p.asking),
			note: fill(S.askNote, { exp: p.exp }),
		},
		...(p.salary === undefined
			? []
			: [{ label: S.lastSalary, value: money(p.salary) }]),
		...(mood ? [{ label: copy.market.columns.mood.label, ...mood }] : []),
	];
};

const productionItem = (p: MarketPlayer): StatItem[] =>
	p.lastSeason === undefined
		? [{ label: S.production, value: copy.market.production.none }]
		: [
				{
					label: S.production,
					value: fill(S.productionValue, {
						season: p.lastSeason,
						games: p.gp,
						av: p.av,
					}),
					note: p.keyStats || undefined,
				},
			];

const factsOf = (p: MarketPlayer): DetailPair[] => [
	{ label: copy.terms.pos.label, value: p.pos },
	{ label: copy.terms.age.label, value: p.age },
];

const injuryNotice = (p: MarketPlayer) =>
	p.injury ? (
		<Text tone="loss">
			{fill(copy.market.marks.out, { games: p.injury.gamesRemaining })}
		</Text>
	) : undefined;

const Evaluation = ({
	p,
	starterOvr,
}: {
	p: MarketPlayer;
	starterOvr: number | undefined;
}) => (
	<Stack gap="sm">
		<SectionHeading>{S.evaluationHeading}</SectionHeading>
		<RoleBlock
			label={copy.terms.currentRole.label}
			range={p.ovr}
			starterOvr={starterOvr}
		/>
		<RoleBlock
			label={copy.terms.potentialRole.label}
			range={p.pot}
			starterOvr={starterOvr}
			unknownTip={UNKNOWN_POT_TITLE}
		/>
		<StatGrid size="sm" columns={2} items={productionItem(p)} />
	</Stack>
);

const SheetBody = ({
	p,
	positions,
	cap,
	mode,
	ctx,
}: Pick<SheetProps, "positions" | "cap" | "mode" | "ctx"> & {
	p: MarketPlayer;
}) => {
	const slot = slotOf(positions, p.pos);
	const block = mode === "view" ? undefined : signBlock(p, ctx);
	return (
		<Stack gap="lg">
			<SheetHead
				title={<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>}
				facts={factsOf(p)}
				notice={injuryNotice(p)}
			/>
			<Stack gap="sm">
				<SectionHeading>{S.capHeading}</SectionHeading>
				<StatGrid size="sm" columns={2} items={capItems(p, cap, mode, ctx)} />
				{block ? <BlockLine block={block} /> : null}
			</Stack>
			<Evaluation p={p} starterOvr={slot?.starterOvr} />
			<Stack gap="sm">
				<SectionHeading>{S.contractHeading}</SectionHeading>
				<StatGrid size="sm" columns={2} items={contractItems(p)} />
			</Stack>
			{slot ? (
				<Stack gap="sm">
					<SectionHeading>
						{fill(S.depthHeading, { pos: slot.pos })}
					</SectionHeading>
					<StatGrid size="sm" columns={2} items={depthItems(slot)} />
				</Stack>
			) : null}
		</Stack>
	);
};

const menuOf = (
	p: MarketPlayer,
	ctx: MarketActionContext,
	release: SheetProps["release"],
): MenuItem[] => [
	...(p.scouting ? [reportItem({ pid: p.pid, scouting: p.scouting })] : []),
	compareItem(p, ctx.season),
	...(release
		? [
				{
					id: "release",
					label: copy.market.actions.release,
					icon: "release" as const,
					danger: true,
					onSelect: () => void release(p),
				},
			]
		: []),
];

// A class that cannot be negotiated with yet still shows the action, so the sheet says when it opens
const LockedNegotiate = ({ ctx }: { ctx: MarketActionContext }) =>
	ctx.lock ? (
		<Button disabled reason={ctx.lock}>
			{copy.market.actions.negotiate}
		</Button>
	) : null;

const BarActions = ({
	p,
	mode,
	ctx,
	release,
}: Pick<SheetProps, "mode" | "ctx" | "release"> & { p: MarketPlayer }) => {
	const watch = watchItem(p);
	return (
		<>
			{mode === "view" ? (
				<LockedNegotiate ctx={ctx} />
			) : (
				<>
					<Button
						variant="primary"
						{...availability(signBlock(p, ctx))}
						onClick={() => void sign(p)}
					>
						{verbOf(p, mode)}
					</Button>
					<Button
						{...availability(negotiateBlock(p, ctx))}
						onClick={() => void ctx.negotiate(p.pid)}
					>
						{copy.market.actions.negotiate}
					</Button>
				</>
			)}
			<IconButton
				icon={watch.icon}
				label={watch.label}
				onClick={watch.onSelect}
			/>
			<Menu
				label={fill(copy.market.actions.menuLabel, { name: p.name })}
				items={menuOf(p, ctx, release)}
			/>
		</>
	);
};

const rowOf = (pid: number) =>
	document.querySelector<HTMLElement>(`tr[data-row="${pid}"]`);

// One player of a market list in the non-modal side sheet: the cap and roster the move would leave first, because a signing is a cap decision, then the scouts' read, the contract ask and the depth he would join. The sheet follows the row clicked, and the full player page is one link away
export const MarketSheet = ({
	player: p,
	positions,
	cap,
	mode,
	ctx,
	release,
	onClose,
}: SheetProps) => (
	<SideSheet
		open={p !== undefined}
		onClose={onClose}
		label={p?.name ?? copy.terms.player.label}
		returnFocus={() => (p ? rowOf(p.pid) : undefined)}
		actions={
			p ? (
				<BarActions p={p} mode={mode} ctx={ctx} release={release} />
			) : undefined
		}
	>
		{p ? (
			<SheetBody p={p} positions={positions} cap={cap} mode={mode} ctx={ctx} />
		) : null}
	</SideSheet>
);
