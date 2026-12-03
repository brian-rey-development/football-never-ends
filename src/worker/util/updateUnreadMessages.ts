import { idb } from "../db/idb.ts";
import { toUI } from "./toUI.ts";

export const countUnreadMessages = (messages: { read: boolean }[]) =>
	messages.filter((message) => !message.read).length;

const updateUnreadMessages = async () => {
	const messages = await idb.merged.messages.getAll();
	await toUI("updateLocal", [
		{ unreadMessages: countUnreadMessages(messages) },
	]);
};

export default updateUnreadMessages;
