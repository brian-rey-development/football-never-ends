import type { WorkerApi } from "@fne/contract";
import type { MissingAsset } from "../../../common/savedTradeTypes.ts";

export type OfferType = Awaited<
	ReturnType<WorkerApi["main"]["getTradingBlockOffers"]>
>[0] & {
	missing?: MissingAsset[];
	missingUser?: MissingAsset[];
	willing?: boolean;
};
