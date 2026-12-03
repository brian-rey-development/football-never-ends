import type { LineTable } from "./types.ts";

export const GM_LINES: LineTable = {
	tradeTalks: {
		agreed: [
			{
				text: "I am open to a conversation and I will look at what {team} sends over.",
			},
			{
				text: "We are open to a deal with {team} if it makes sense for {rival}.",
			},
			{
				text: "I have a few needs at {rival} and a call with {team} could help both of us.",
			},
			{
				text: "I will always take a call and I will listen to what {team} offers.",
				archetype: ["opportunist"],
			},
		],
		agreedReluctantly: [
			{
				text: "I will listen to {team} but I am not promising {rival} will do anything.",
			},
			{ text: "We can talk but {rival} has its own plan and it comes first." },
			{
				text: "I will take the call and I do not expect much from {team}.",
				archetype: ["accountant", "traditionalist"],
			},
		],
		refused: [
			{ text: "We are not looking to trade with {team} right now." },
			{
				text: "I have nothing to discuss with {team} and {rival} is set for now.",
			},
			{
				text: "Our roster at {rival} is where I want it and I am not shopping anyone.",
			},
			{
				text: "I do not see a fit between {rival} and {team} at the moment.",
				archetype: ["draftBuilder", "traditionalist"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I told you {rival} is not interested and you pressed again so do not call soon.",
				approach: ["press"],
			},
			{
				text: "I do not like being pressed by {team} and the next call will not go well.",
			},
			{
				text: "I gave {team} my answer and nothing at {rival} will change it this week.",
			},
			{
				text: "We are done discussing this and I will remember how {team} handled it.",
			},
		],
	},
	grievance: {
		agreed: [
			{
				text: "I appreciate you raising it and I think {rival} and {team} are fine now.",
			},
			{
				text: "I held that against {team} for a while and I am willing to let it go.",
			},
			{ text: "That is behind us and I would deal with {team} again." },
		],
		agreedReluctantly: [
			{
				text: "I hear you but it will take more than a conversation to fix it with {rival}.",
			},
			{
				text: "I will take that as an apology and we will see how {team} acts next.",
			},
			{
				text: "It still bothers me and I am willing to move on slowly with {team}.",
			},
		],
		refused: [
			{
				text: "I do not think this changes what happened and {rival} remembers it.",
			},
			{
				text: "I heard the explanation from {team} and it does not change what I think.",
				approach: ["explain"],
			},
			{
				text: "I will need more than a phone call from {team} to forget that.",
			},
			{
				text: "I was straight with {team} at the time and I expected the same back.",
				archetype: ["traditionalist", "accountant"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I do not want an explanation from {team} now and I do not want one later.",
				approach: ["explain"],
			},
			{
				text: "You are making this worse for {team} and I am ending this conversation.",
			},
			{
				text: "I gave {team} my answer and I do not want to talk about it again.",
			},
			{
				text: "I have not forgotten what {team} did and this call changes nothing.",
			},
		],
	},
	askPlayer: {
		agreed: [
			{
				text: "I will be straight with you. {player} is not going anywhere and {rival} will not take a call on that.",
				stance: "untouchable",
			},
			{
				text: "I will tell you plainly that {player} is off the table for {rival}.",
				stance: "untouchable",
			},
			{
				text: "We built part of this roster around {player} and that part is not for sale.",
				stance: "untouchable",
			},
			{
				text: "I will be straight with you. I would listen on {player} if the offer was right.",
				stance: "wouldListen",
			},
			{
				text: "We would hear an offer for {player} but {rival} will not give that away.",
				stance: "wouldListen",
			},
			{
				text: "I will not shop {player} but I will take a call from {team} about it.",
				stance: "wouldListen",
			},
			{
				text: "I will be straight with you. {player} is available at the right price.",
				stance: "available",
			},
			{
				text: "We would move {player} for the right return and {rival} has said as much to others.",
				stance: "available",
			},
			{
				text: "I will tell you that {player} is on the market if {team} wants to ask about it.",
				stance: "available",
			},
		],
		agreedReluctantly: [
			{
				text: "I did not plan to say it but {player} is not going anywhere from {rival}.",
				stance: "untouchable",
			},
			{
				text: "I will give you this much and {player} is off the table for {rival}.",
				stance: "untouchable",
			},
			{
				text: "I would rather not say it but {player} is not for sale at {rival}.",
				stance: "untouchable",
			},
			{
				text: "I will listen on {player} but I do not want that repeated around the league.",
				stance: "wouldListen",
			},
			{
				text: "I would hear an offer for {player} and that is all I will say about it.",
				stance: "wouldListen",
			},
			{
				text: "I will not say more than this and {rival} would listen on {player}.",
				stance: "wouldListen",
			},
			{
				text: "I will tell you this once and {player} can be had at {rival} for the right price.",
				stance: "available",
			},
			{
				text: "I would rather not say it but {player} is available if {team} calls.",
				stance: "available",
			},
			{
				text: "I will give you that much and {rival} is open to moving {player}.",
				stance: "available",
			},
		],
		refused: [
			{ text: "I am not going to talk about {player} with {team} right now." },
			{
				text: "I do not discuss my roster at {rival} before there is an offer on the table.",
			},
			{
				text: "That is a question about {player} I would rather keep to myself.",
			},
		],
		refusedAnnoyed: [
			{
				text: "I said no once about {player} and you asked again so this ends here.",
				approach: ["press"],
			},
			{ text: "I do not like being pressed about {player} by {team}." },
			{
				text: "I have nothing to add about {player} and I do not want {team} asking again.",
			},
			{
				text: "We are not discussing {player} and I will remember that you asked twice.",
			},
		],
	},
};
