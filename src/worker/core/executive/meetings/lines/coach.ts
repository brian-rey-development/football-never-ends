import type { LineTable } from "./types.ts";

export const COACH_LINES: LineTable = {
	training: {
		agreed: [
			{
				text: "We can put more camp time into {focus}. I will rework the schedule this week.",
			},
			{ text: "I will shift our practice time toward {focus} starting now." },
			{
				text: "I have wanted more work on {focus} with this roster so the change suits me.",
				archetype: ["teacher"],
			},
			{
				text: "The players will like the change to {focus} and I will tell them it came from you.",
				archetype: ["motivator"],
			},
			{
				text: "A plan built around {focus} is easy to run and I will have it ready by the next practice.",
				archetype: ["gameManager"],
			},
		],
		agreedReluctantly: [
			{
				text: "I will move our focus to {focus} but something else will get less time.",
			},
			{
				text: "I will do it, but rebuilding practice around {focus} costs us time this week.",
			},
			{
				text: "I plan practice a week ahead and a change to {focus} breaks that plan. I will do it once.",
				archetype: ["gameManager"],
			},
			{
				text: "I think our current work is right for {team} but I will try {focus} for a while.",
				archetype: ["offensiveMind", "defensiveMind"],
			},
		],
		refused: [
			{
				text: "I do not want to change our plan for {focus} in the middle of what we are doing.",
			},
			{
				text: "I think our current work is right for {team} and I am not moving to {focus}.",
			},
			{
				text: "I know what our practices need and it is not a turn to {focus}.",
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "Our practice schedule is set and I will not rebuild it around {focus}.",
				archetype: ["gameManager"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I run practice and I do not take orders on {focus} from the front office.",
				approach: ["insist"],
			},
			{
				text: "You pushed on {focus} after I gave you my answer and I did not like that.",
				approach: ["insist"],
			},
			{
				text: "Pushing me on {focus} in front of the staff costs you more than it wins.",
				archetype: ["motivator"],
				approach: ["insist"],
			},
			{
				text: "Practice is my call and {team} does not need more {focus} from me right now.",
			},
			{
				text: "I hired my staff to plan practice and a front office request for {focus} is not welcome.",
			},
			{
				text: "Bring me players and I will handle {focus} because the schedule is mine to set.",
			},
		],
	},
	youngPlayer: {
		agreed: [
			{ text: "I will find more snaps for {player} starting this week." },
			{
				text: "I will give {player} a bigger role in the rotation and see what happens.",
			},
			{
				text: "I have been waiting to play {player} more and I am glad you brought it up.",
				archetype: ["teacher"],
			},
			{
				text: "I will put {player} in a few more situations where a mistake will not cost us.",
				archetype: ["gameManager"],
			},
		],
		agreedReluctantly: [
			{
				text: "I will give {player} a few more snaps but the starters stay the starters.",
			},
			{
				text: "I will try {player} in a bigger role and if it costs us a game it ends there.",
			},
			{
				text: "I will play {player} more in practice before I do it on game day.",
				archetype: ["gameManager", "defensiveMind"],
			},
		],
		refused: [
			{
				text: "{player} is not ready for more and I will not play a player to make a point.",
			},
			{
				text: "The players ahead of {player} earned their snaps and that does not change this week.",
			},
			{
				text: "I do not play young players over proven ones and {player} is no exception.",
				archetype: ["gameManager"],
			},
			{
				text: "I need to win now and {player} does not help me do that yet.",
				archetype: ["offensiveMind", "motivator"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I have told you what I think about {player} and you keep pushing. Let me coach the team.",
				approach: ["insist"],
			},
			{ text: "Who plays is my call and I am not changing it for {player}." },
			{
				text: "I made my decision about {player} and I do not want it reopened.",
			},
			{
				text: "If you push me on {player} again the locker room will hear about it.",
				archetype: ["motivator"],
			},
		],
	},
	scheme: {
		agreed: [
			{
				text: "I can move us to the {scheme} offense. It will take some time but I will make it work.",
			},
			{
				text: "I will install {scheme} concepts this week and build from there.",
			},
			{
				text: "I have run {scheme} before and I know how to teach it so let us do it.",
				archetype: ["offensiveMind"],
			},
			{
				text: "I will teach the {scheme} offense to the players and make it fit {team}.",
				archetype: ["teacher"],
			},
		],
		agreedReluctantly: [
			{
				text: "I will switch to the {scheme} offense but I think we will lose something in the process.",
			},
			{
				text: "I will run {scheme} if you want but this roster was not built for it.",
			},
			{
				text: "I built this offense myself and I will change it to {scheme} only because you asked.",
				archetype: ["offensiveMind"],
			},
		],
		refused: [
			{
				text: "I will not change to {scheme} with this roster and this schedule.",
			},
			{ text: "Our offense fits the players we have and {scheme} does not." },
			{
				text: "I know my offense better than anyone and {scheme} is a step back for {team}.",
				archetype: ["offensiveMind"],
			},
			{
				text: "Changing to {scheme} in the middle of this would be a mistake and I will not do it.",
				archetype: ["gameManager", "defensiveMind"],
			},
		],
		refusedAnnoyed: [
			{
				text: "The offense is mine to design and I am not moving to {scheme}.",
			},
			{
				text: "I gave you my answer on {scheme} and I will not give it again.",
			},
			{
				text: "You asked me twice to run {scheme} and my answer was the same both times.",
				approach: ["insist"],
			},
			{
				text: "Running {scheme} would mean throwing out my own work and I will not do that.",
				archetype: ["offensiveMind"],
			},
		],
	},
	confidence: {
		agreed: [
			{
				text: "I appreciate you saying that in front of the {team} players and it means something to me.",
				approach: ["back"],
			},
			{
				text: "Having the front office behind me helps with the locker room at {team}.",
				approach: ["back"],
			},
			{
				text: "I will keep working and I am glad to have your support at {record}.",
				approach: ["back"],
				form: "winning",
			},
			{
				text: "The {team} players will hear that and it will help me in the locker room.",
				approach: ["back"],
				archetype: ["motivator"],
			},
			{
				text: "You are right to push and I will answer it with {team} on the field.",
				approach: ["challenge"],
			},
			{
				text: "I hear you on this and I will have changes for {team} this week.",
				approach: ["challenge"],
			},
			{
				text: "I needed to hear that and I will pass it on to the {team} players.",
				approach: ["challenge"],
				archetype: ["motivator", "teacher"],
			},
		],
		agreedReluctantly: [
			{
				text: "I appreciate the support but results at {team} are what decide this for me.",
				approach: ["back"],
			},
			{
				text: "Thank you for saying it but a public statement does not win games for {team}.",
				approach: ["back"],
			},
			{
				text: "I would rather the front office say nothing and let {team} play.",
				approach: ["back"],
				archetype: ["gameManager"],
			},
			{
				text: "I do not like the tone but I will take it and keep working with {team}.",
				approach: ["challenge"],
			},
			{
				text: "I will look at what you said about {team} even though I disagree with most of it.",
				approach: ["challenge"],
			},
			{
				text: "I will think about what you told me and give {team} an answer on the field.",
				approach: ["challenge"],
			},
		],
		refused: [
			{
				text: "I do not need a public statement about {team} from you and I would rather you did not make one.",
				approach: ["back"],
			},
			{
				text: "A statement from the front office makes it look like my job is in question at {team}.",
				approach: ["back"],
			},
			{
				text: "I will answer for {team} myself and I do not need you to speak for me.",
				approach: ["back"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "I disagree with your read on {team} and I will say that to your face.",
				approach: ["challenge"],
			},
			{
				text: "The team has done what I asked of it and I do not see where I let {team} down.",
				approach: ["challenge"],
			},
			{
				text: "I will not be second-guessed on how I coach {team}.",
				approach: ["challenge"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
		],
		refusedAnnoyed: [
			{
				text: "Backing me in public tells everyone at {team} my job is in doubt and I do not want that.",
				approach: ["back"],
			},
			{
				text: "A statement like that does me no good with {team} and I do not appreciate it.",
				approach: ["back"],
			},
			{
				text: "I will deal with {team} on my own terms after a comment like that.",
				approach: ["back"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "You challenge me when {team} needs support and I do not forget that.",
				approach: ["challenge"],
			},
			{
				text: "I have said my piece on {team} and I do not want to have this talk again.",
				approach: ["challenge"],
			},
			{
				text: "I expected more from the front office at {team} than a challenge like this.",
				approach: ["challenge"],
				archetype: ["motivator"],
			},
		],
	},
};
