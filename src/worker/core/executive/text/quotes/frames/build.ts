import type {
	ExecutiveArchetype,
	QuoteOccasion,
} from "../../../../../../common/executiveTypes.ts";
import type {
	FrameRequirement,
	QuoteBluntness,
	QuoteFrame,
	QuoteIntent,
	QuoteTone,
	QuoteTopic,
} from "./schema.ts";

type FrameTags = {
	lean?: readonly ExecutiveArchetype[];
	bluntness?: QuoteBluntness;
	topic?: QuoteTopic;
	requires?: readonly FrameRequirement[];
	joke?: true;
};

export type FrameRow = readonly [
	id: string,
	register: QuoteFrame["register"],
	part: QuoteFrame["part"],
	text: string,
	tags?: FrameTags,
];

export const P = "plain";
export const F = "formal";
export const LEAD = "lead";
export const BODY = "body";
export const CLOSE = "close";
export const ACQUIRE: readonly QuoteOccasion[] = ["tradeCompleted", "signing"];
export const LATE: readonly QuoteOccasion[] = ["tradeDeadline", "seasonEnd"];
const withLean = (
	tags: FrameTags,
	lean: readonly ExecutiveArchetype[],
): FrameTags => (lean.length === 0 ? tags : { ...tags, lean });

export const blunt = (...lean: ExecutiveArchetype[]) =>
	withLean({ bluntness: "blunt" }, lean);

export const diplo = (...lean: ExecutiveArchetype[]) =>
	withLean({ bluntness: "diplomatic" }, lean);

const optionalTags = ({
	lean,
	bluntness,
	topic,
	requires,
	joke,
}: FrameTags) => ({
	...(lean === undefined ? {} : { lean: [...lean] }),
	...(bluntness === undefined ? {} : { bluntness }),
	...(topic === undefined ? {} : { topic }),
	...(requires === undefined ? {} : { requires: [...requires] }),
	...(joke === undefined ? {} : { joke }),
});

const toFrame =
	(
		occasions: readonly QuoteOccasion[],
		intent: QuoteIntent,
		candid: boolean,
		tone?: QuoteTone,
	) =>
	([id, register, part, text, tags = {}]: FrameRow): QuoteFrame => ({
		id,
		occasions: [...occasions],
		intent,
		candid,
		register,
		part,
		text,
		...optionalTags(tags),
		...(tone === undefined ? {} : { tone }),
	});

export const group = (
	occasions: readonly QuoteOccasion[],
	intent: QuoteIntent,
	candid: boolean,
	rows: readonly FrameRow[],
): QuoteFrame[] => rows.map(toFrame(occasions, intent, candid));
