import type { LineTable } from "./types.ts";

export const GM_LINES: LineTable = {
	tradeTalks: {
		agreed: [
			{
				text: "That works, so have {team} send something over and we'll take a look.",
			},
			{
				text: "I'm happy to explore it if there's something that works for {team} and {rival}.",
			},
			{
				text: "We've got a few holes to fill at {rival}. Let's see if there's something we can work out with {team}.",
			},
			{
				text: "I'm always open to doing business. Tell me what {team} has in mind.",
				archetype: ["opportunist"],
			},
		],
		agreedReluctantly: [
			{
				text: "I'll hear what {team} has to offer, but don't take that as a commitment from {rival}.",
			},
			{
				text: "We can have the conversation. Just understand that our roster priorities at {rival} haven't changed.",
			},
			{
				text: "I'm not sure there's much of a deal here, but I'll look at what {team} puts together.",
				archetype: ["accountant", "traditionalist"],
			},
		],
		refused: [
			{ text: "We're going to pass on trade discussions with {team} for now." },
			{
				text: "I don't see anything we need from {team} at the moment. We're comfortable with where things stand at {rival}.",
			},
			{
				text: "I'm happy with the group we've assembled at {rival}. We're not actively looking to make a move.",
			},
			{
				text: "I don't see a deal between {rival} and {team} that makes sense for us right now.",
				archetype: ["draftBuilder", "traditionalist"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I already told you where {rival} stands. Give it a rest for a while.",
				approach: ["press"],
			},
			{
				text: "I've been pretty clear. I don't appreciate the way {team} is trying to force this conversation.",
			},
			{
				text: "I've given {team} an answer. The situation at {rival} isn't going to change because you keep calling.",
			},
			{
				text: "We are done here. I'll keep in mind how {team} approached this the next time we talk.",
			},
		],
	},
	grievance: {
		agreed: [
			{
				text: "I appreciate you reaching out. As far as I'm concerned, we're good between {rival} and {team}.",
			},
			{
				text: "I wasn't happy with how things went with {team}, but I'm willing to put it behind us.",
			},
			{
				text: "We are just fine. I'd have no problem doing another deal with {team}.",
			},
		],
		agreedReluctantly: [
			{
				text: "I appreciate the call, but we've still got some trust to rebuild at {rival}.",
			},
			{
				text: "I'll accept the apology. Let's see how things go the next time we do business with {team}.",
			},
			{
				text: "I'm willing to get back to a working relationship with {team}. I'm not quite ready to say everything's fine.",
			},
		],
		refused: [
			{
				text: "I appreciate you reaching out, but it doesn't change what happened from our end at {rival}.",
			},
			{
				text: "I've heard your side of it. I still have concerns about how {team} handled things.",
				approach: ["explain"],
			},
			{
				text: "It's going to take more than one conversation before I'm comfortable dealing with {team} again.",
			},
			{
				text: "I dealt with {team} in good faith. I still don't believe I got the same treatment in return.",
				archetype: ["traditionalist", "accountant"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I've heard enough about how {team} wants to explain this. I don't need another version of the story.",
				approach: ["explain"],
			},
			{
				text: "That isn't helping anyone. If that's how {team} wants to handle it, there's nothing more to discuss.",
			},
			{
				text: "I've been clear with {team} about where we stand. Don't bring this up again.",
			},
			{
				text: "I remember exactly what {team} did. This conversation hasn't changed a thing.",
			},
		],
	},
	askPlayer: {
		agreed: [
			{
				text: "You can save yourself the trouble of putting an offer together. {player} is staying with {rival}.",
				stance: "untouchable",
			},
			{
				text: "We have nothing to discuss on {player}. We're keeping that player at {rival}.",
				stance: "untouchable",
			},
			{
				text: "We see {player} as a big part of what we're building. We're not entertaining offers.",
				stance: "untouchable",
			},
			{
				text: "I'd listen on {player}. I'm not saying we'd make a deal, but you can put something in front of me.",
				stance: "wouldListen",
			},
			{
				text: "We're open to hearing a number on {player}, but it would take a substantial return for {rival} to consider moving forward.",
				stance: "wouldListen",
			},
			{
				text: "We're not actively shopping {player}. If {team} has something serious in mind, I'll listen.",
				stance: "wouldListen",
			},
			{
				text: "We'd move {player} if we can agree on the compensation.",
				stance: "available",
			},
			{
				text: "We're open to trading {player}. That's the message {rival} has given other clubs as well.",
				stance: "available",
			},
			{
				text: "We're taking calls on {player}. If {team} is interested, let's talk compensation.",
				stance: "available",
			},
		],
		agreedReluctantly: [
			{
				text: "I'll save you some time on this one. {player} isn't leaving {rival}.",
				stance: "untouchable",
			},
			{
				text: "I can only tell you that {player} isn't available. That's the position at {rival}.",
				stance: "untouchable",
			},
			{
				text: "I generally don't discuss individual players like this, but {player} is staying with {rival}.",
				stance: "untouchable",
			},
			{
				text: "I'd hear an offer on {player}, but I need you to keep that between us.",
				stance: "wouldListen",
			},
			{
				text: "I'll look at a proposal for {player}. I'm not getting into our valuation over this call.",
				stance: "wouldListen",
			},
			{
				text: "I'm not going to discuss our asking price. I can tell you {rival} would listen on {player}.",
				stance: "wouldListen",
			},
			{
				text: "I'd ask you to keep this quiet for now. {player} could be available if the return makes sense for {rival}.",
				stance: "available",
			},
			{
				text: "I'd prefer to keep this internal, but we would discuss moving {player} if {team} put an offer together.",
				stance: "available",
			},
			{
				text: "I'll give you a straight answer, and I'd appreciate some discretion. {rival} is willing to move {player}.",
				stance: "available",
			},
		],
		refused: [
			{
				text: "I'm not prepared to discuss {player} with {team} at this point.",
			},
			{
				text: "You can send over a formal offer if you have one. I'm not going to discuss the availability of players at {rival} otherwise.",
			},
			{
				text: "I'd rather not get into our plans for {player} right now.",
			},
		],
		refusedAnnoyed: [
			{
				text: "I told you I wasn't discussing {player}. That's the end of the conversation.",
				approach: ["press"],
			},
			{
				text: "I don't appreciate {player} being brought up repeatedly by {team}.",
			},
			{
				text: "I've said all I'm going to say about {player}. I don't want another call from {team} on this.",
			},
			{
				text: "I've already declined to discuss {player}. Pushing me again isn't doing our relationship any favors.",
			},
		],
	},
};
