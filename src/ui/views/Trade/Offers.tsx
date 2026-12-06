import type { ReactNode } from "react";
import type { MissingAsset } from "../../../common/savedTradeTypes.ts";
import {
	Button,
	Stack,
	Table,
	Menu,
	sortRows,
	useSort,
	type MenuItem,
	type SortValue,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import type { RankedColumn } from "../FreeAgents/MarketTable.tsx";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { fullName } from "../../util/links.ts";
import type { OfferType } from "../../components/TradeOffers/Offer.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { impactScore, positionChanges, type ImpactPlayer } from "./impact.ts";
import { ImpactBars, PayrollBar, payrollScale } from "./OfferImpact.tsx";
import { playerParts, productionLine } from "./offerText.ts";
import { useSaveItem } from "./useSavedTrade.ts";
import { money, moneyMillions } from "../../components/domain/money.ts";

type OfferColumn = RankedColumn<OfferType>;

const missingKey = (asset: MissingAsset) =>
	"pid" in asset
		? `${asset.type}-${asset.pid}`
		: "desc" in asset
			? `${asset.type}-${asset.desc}`
			: asset.type;

// Every past draft pick reads the same line, so it is listed once
const uniqueMissing = (missing: MissingAsset[]) => [
	...new Map(missing.map((asset) => [missingKey(asset), asset])).values(),
];

type PlayerProblem = Exclude<MissingAsset, { type: "tradedPick" }>;

const problemText = (asset: PlayerProblem) => {
	switch (asset.type) {
		case "retired":
			return fill(copy.trade.offers.problems.retired, { name: asset.name });
		case "noLongerOnTeam":
			return fill(copy.trade.offers.problems.noLongerOnTeam, {
				name: asset.name,
			});
		case "untradable":
			return fill(copy.trade.offers.problems.untradable, {
				name: asset.name,
				message: asset.message,
			});
		case "deletedPlayer":
			return fill(copy.trade.offers.problems.deletedPlayer, {
				pid: asset.pid,
			});
		case "pastDraft":
			return copy.trade.offers.problems.pastDraft;
	}
};

const MissingLine = ({ asset }: { asset: MissingAsset }) =>
	asset.type === "tradedPick" ? (
		<>
			<SafeHtml dirty={asset.desc} /> {copy.trade.offers.tradedAway}
		</>
	) : (
		<>{problemText(asset)}</>
	);

const Problems = ({
	missing,
	willing,
}: {
	missing: MissingAsset[];
	willing: boolean | undefined;
}) => (
	<>
		{uniqueMissing(missing).map((asset) => (
			<Text key={missingKey(asset)} tone="loss" as="div">
				<MissingLine asset={asset} />
			</Text>
		))}
		{willing === false ? (
			<Text tone="loss" as="div">
				{copy.trade.offers.noLongerWanted}
			</Text>
		) : null}
	</>
);

const OfferPlayer = ({ p }: { p: OfferType["players"][number] }) => (
	<div>
		<PlayerCell
			pid={p.pid}
			name={fullName(p)}
			sub={playerParts(p, moneyMillions)}
			detail={productionLine(p.stats)}
		/>
	</div>
);

const AssetRows = ({
	players,
	picks,
}: Pick<OfferType, "players" | "picks">) => (
	<>
		{players.map((p) => (
			<OfferPlayer key={p.pid} p={p} />
		))}
		{picks.map((dp) => (
			<div key={dp.dpid}>
				<SafeHtml dirty={dp.desc} />
			</div>
		))}
	</>
);

const AssetList = ({
	players,
	picks,
	problems,
}: Pick<OfferType, "players" | "picks"> & { problems?: ReactNode }) =>
	players.length + picks.length === 0 && !problems ? (
		<Text tone="muted">{copy.trade.offers.nothing}</Text>
	) : (
		<Stack gap="sm">
			<AssetRows players={players} picks={picks} />
			{problems}
		</Stack>
	);

const OfferTeam = ({ offer }: { offer: OfferType }) => (
	<>
		<TeamCell tid={offer.tid} />
		<Text tone="sub">
			{helpers.formatRecord(offer)}, {offer.strategy}
		</Text>
	</>
);

const incomingOf = (offer: OfferType): ImpactPlayer[] =>
	offer.players.map((p) => ({
		pid: p.pid,
		pos: p.ratings.pos,
		ovr: p.ratings.ovr,
		range: p.ratings.ovrRange,
	}));

const impactOf = (offer: OfferType, roster: ImpactPlayer[]) =>
	positionChanges(roster, offer.pidsUser, incomingOf(offer));

const payrollOf = (offer: OfferType) => {
	const [mine] = offer.summary.teams;
	return { before: mine.payrollBeforeTrade, after: mine.payrollAfterTrade };
};

export const negotiateOffer = (offer: OfferType) =>
	void toWorker("actions", "tradeFor", {
		tid: offer.tid,
		otherPids: offer.pids,
		otherDpids: offer.dpids,
		userPids: offer.pidsUser,
		userDpids: offer.dpidsUser,
	});

type OfferHandlers = {
	negotiate: (offer: OfferType) => void;
	remove?: (offer: OfferType) => void;
};

const dealSide = (tid: number, pids: number[], dpids: number[]) => ({
	tid,
	pids,
	pidsExcluded: [],
	dpids,
	dpidsExcluded: [],
});

const dismissItems = (offer: OfferType, remove: OfferHandlers["remove"]) =>
	remove
		? [
				{
					id: "remove",
					label: copy.trade.offers.dismiss,
					icon: "close" as const,
					onSelect: () => remove(offer),
				},
			]
		: [];

const OfferActions = ({
	offer,
	handlers,
}: {
	offer: OfferType;
	handlers: OfferHandlers;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const saveItem = useSaveItem([
		dealSide(userTid, offer.pidsUser, offer.dpidsUser),
		dealSide(offer.tid, offer.pids, offer.dpids),
	]);
	const items: MenuItem[] = [saveItem, ...dismissItems(offer, handlers.remove)];
	return <Menu label={copy.trade.offers.menu} items={items} />;
};

const GetCell = ({ offer }: { offer: OfferType }) => (
	<AssetList
		players={offer.players}
		picks={offer.picks}
		problems={
			<Problems missing={offer.missing ?? []} willing={offer.willing} />
		}
	/>
);

const GiveCell = ({ offer }: { offer: OfferType }) => (
	<AssetList
		players={offer.playersUser}
		picks={offer.picksUser}
		problems={
			<Problems missing={offer.missingUser ?? []} willing={undefined} />
		}
	/>
);

const capSpace = (offer: OfferType, salaryCap: number, capped: boolean) =>
	capped ? salaryCap - offer.payroll : offer.payroll;

const useColumns = (
	showGive: boolean,
	handlers: OfferHandlers,
	offers: OfferType[],
	roster: ImpactPlayer[],
): OfferColumn[] => {
	const { salaryCap, salaryCapType } = useLocal(["salaryCap", "salaryCapType"]);
	const capped = salaryCapType !== "none";
	const scale = payrollScale(
		offers.map(payrollOf),
		capped ? salaryCap : undefined,
	);
	return [
		{
			key: "team",
			...copy.terms.team,
			align: "left",
			cell: (offer) => <OfferTeam offer={offer} />,
		},
		{
			key: "get",
			label: copy.trade.deal.get,
			align: "left",
			cell: (offer) => <GetCell offer={offer} />,
		},
		...(showGive
			? [
					{
						key: "give",
						label: copy.trade.deal.give,
						align: "left" as const,
						cell: (offer: OfferType) => <GiveCell offer={offer} />,
					},
				]
			: []),
		{
			key: "impact",
			...copy.terms.rosterImpact,
			align: "left",
			cell: (offer) => <ImpactBars changes={impactOf(offer, roster)} />,
			sortable: true,
			sortValue: (offer) => impactScore(impactOf(offer, roster)),
		},
		{
			key: "payroll",
			label: copy.trade.deal.payrollAfter,
			align: "left",
			cell: (offer) => <PayrollBar payroll={payrollOf(offer)} scale={scale} />,
			sortable: true,
			sortValue: (offer) => payrollOf(offer).after,
		},
		{
			key: "cap",
			label: capped
				? copy.trade.offers.theirCapSpace
				: copy.trade.offers.theirPayroll,
			cell: (offer) => money(capSpace(offer, salaryCap, capped)),
			sortable: true,
			sortValue: (offer) => capSpace(offer, salaryCap, capped),
		},
		{
			key: "negotiate",
			label: <VisuallyHidden>{copy.market.actions.negotiate}</VisuallyHidden>,
			cell: (offer) => (
				<Button onClick={() => handlers.negotiate(offer)}>
					{copy.market.actions.negotiate}
				</Button>
			),
		},
		{
			key: "actions",
			label: (
				<VisuallyHidden>{copy.market.columns.actions.label}</VisuallyHidden>
			),
			cell: (offer) => <OfferActions offer={offer} handlers={handlers} />,
		},
	];
};

export const offerKey = (offer: OfferType) =>
	[offer.tid, offer.pids, offer.dpids, offer.pidsUser, offer.dpidsUser]
		.map(String)
		.join("|");

type OffersTableProps = {
	offers: OfferType[];
	showGive: boolean;
	handlers: OfferHandlers;
	empty: ReactNode;
	roster: ImpactPlayer[];
};

// AI offers side by side, best for the user's team first, each one a click from the trade screen
export const OffersTable = (props: OffersTableProps) => {
	const columns = useColumns(
		props.showGive,
		props.handlers,
		props.offers,
		props.roster,
	);
	const sort = useSort({ key: "impact", dir: "desc" });
	const byKey = new Map(columns.map((col) => [col.key, col.sortValue]));
	const value = (offer: OfferType, key: string): SortValue =>
		byKey.get(key)?.(offer);
	return (
		<Table
			columns={columns}
			rows={sortRows(props.offers, sort, value)}
			rowKey={offerKey}
			sort={sort}
			empty={props.empty}
		/>
	);
};
