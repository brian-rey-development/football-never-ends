import type { MessageWithoutKey } from "../../common/types/messages.ts";
import { escapeHtml } from "../../common/escapeHtml.ts";
import { idb } from "../db/idb.ts";
import helpers from "./helpers.ts";
import logEvent from "./logEvent.ts";
import updateUnreadMessages from "./updateUnreadMessages.ts";

const FALLBACK_SUBJECT = "Read it";

// Puts a message in the user's inbox and pops a notice linking to it, so new mail is seen without opening the inbox
export const deliverMessage = async (message: MessageWithoutKey) => {
	const mid = await idb.cache.messages.add(message);
	const url = helpers.leagueUrl(["message", mid]);
	const subject = escapeHtml(message.subject ?? FALLBACK_SUBJECT);
	await logEvent({
		type: "info",
		text: `New message from ${escapeHtml(message.from)}: <a href="${url}">${subject}</a>`,
		saveToDb: false,
	});
	await updateUnreadMessages();
	return mid;
};
