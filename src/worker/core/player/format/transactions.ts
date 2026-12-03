import { PHASE } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import type { AbbrevsLookup } from "./types.ts";

type Transaction = NonNullable<Player["transactions"]>[number];

type TransactionRequest = {
	p: Player;
	season: number | undefined;
	tid: number | undefined;
	abbrevsCache: AbbrevsLookup | undefined;
};

export const getLatestTransaction = (
	transactions: Player["transactions"],
	season: number | undefined,
	tid: number | undefined,
) => {
	if (!transactions || transactions.length === 0) {
		return;
	}
	if (season === undefined || season >= g.get("season")) {
		return transactions.at(-1);
	}

	// Iterate over transactions backwards, find most recent one that was before the supplied season
	return transactions.findLast(
		(t) =>
			(tid === undefined || t.tid === tid) &&
			(t.season < season || (t.season === season && t.phase <= PHASE.PLAYOFFS)),
	);
};

const describeDraft = (
	transaction: Extract<Transaction, { type: "draft" }>,
) => {
	const { season, phase, pickNum } = transaction;
	const draftName =
		phase === PHASE.FANTASY_DRAFT
			? `${season} fantasy draft`
			: phase === PHASE.EXPANSION_DRAFT
				? `${season} expansion draft`
				: `<a href="${helpers.leagueUrl(["draft_history", season])}">${season} draft</a>`;

	return `${helpers.ordinal(pickNum)} pick in the ${draftName}`;
};

// An abbrev that is not loaded means formatting was set up without the abbrevs it needs, so the error says what was asked for
const describeMissingAbbrev = (
	error: unknown,
	{ p, season, tid, abbrevsCache }: TransactionRequest,
	transaction: Transaction,
) => {
	const data = abbrevsCache
		? Object.fromEntries(
				Array.from(abbrevsCache.data, ([key, byTid]) => [
					key,
					Object.fromEntries(byTid),
				]),
			)
		: {};
	const message = error instanceof Error ? error.message : String(error);
	return new Error(
		`${message} - ${JSON.stringify({ transactions: p.transactions, season, tid, transaction })} - ${JSON.stringify({ data })}`,
	);
};

const getTradeAbbrev = (
	request: TransactionRequest,
	transaction: Extract<Transaction, { type: "trade" }>,
) => {
	try {
		return (
			request.abbrevsCache?.get(transaction.season, transaction.fromTid) ??
			"???"
		);
	} catch (error) {
		throw describeMissingAbbrev(error, request, transaction);
	}
};

const describeTrade = (
	request: TransactionRequest,
	transaction: Extract<Transaction, { type: "trade" }>,
) => {
	const abbrev = getTradeAbbrev(request, transaction);
	const url =
		transaction.eid !== undefined
			? helpers.leagueUrl(["trade_summary", transaction.eid])
			: helpers.leagueUrl([
					"roster",
					`${abbrev}_${transaction.fromTid}`,
					transaction.season,
				]);
	return `Trade with <a href="${url}">${abbrev} in ${transaction.season}</a>`;
};

const describeSisyphus = (
	{ abbrevsCache }: TransactionRequest,
	transaction: Extract<Transaction, { type: "sisyphus" }>,
) => {
	const abbrev =
		abbrevsCache?.get(transaction.season, transaction.fromTid) ?? "???";
	const url = helpers.leagueUrl([
		"roster",
		`${abbrev}_${transaction.fromTid}`,
		transaction.season,
	]);
	return `Sisyphus Mode with <a href="${url}">${abbrev} in ${transaction.season}</a>`;
};

const describeTransaction = (
	request: TransactionRequest,
	transaction: Transaction,
) => {
	switch (transaction.type) {
		case "draft":
			return describeDraft(transaction);
		case "freeAgent":
			return `Free agent signing in ${transaction.season}`;
		case "trade":
			return describeTrade(request, transaction);
		case "godMode":
			return `God Mode in ${transaction.season}`;
		case "import":
			return `Imported in ${transaction.season}`;
		case "sisyphus":
			return describeSisyphus(request, transaction);
	}
};

/** The latest transaction as text for the UI, or an empty string for a player with none. */
export const formatLatestTransaction = (request: TransactionRequest) => {
	const { p, season, tid } = request;
	const transaction = getLatestTransaction(p.transactions, season, tid);
	return transaction ? describeTransaction(request, transaction) : "";
};
