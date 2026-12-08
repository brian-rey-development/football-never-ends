import type { LineTable } from "./types.ts";

export const COACH_LINES: LineTable = {
	training: {
		agreed: [
			{
				text: "We can devote another period or two to {focus}. I'll work it into the practice schedule.",
			},
			{
				text: "That's reasonable, so I'll have the staff adjust the schedule to emphasize {focus}.",
			},
			{
				text: "I've been looking for an opportunity to spend more individual and group time on {focus}, so let's do it.",
				archetype: ["teacher"],
			},
			{
				text: "I think the guys will respond well to more work on {focus}. I'll get the staff on board.",
				archetype: ["motivator"],
			},
			{
				text: "We can make {focus} a bigger part of the next practice script without disrupting the rest of the install.",
				archetype: ["gameManager"],
			},
		],
		agreedReluctantly: [
			{
				text: "I'll make more room for {focus}, but understand that we're taking reps away from something else.",
			},
			{
				text: "All right, I'll adjust the schedule for {focus}. It puts us a little behind on what we had planned.",
			},
			{
				text: "I'll find time for {focus}, but I've already scripted the week. I don't want to make a habit of changing it.",
				archetype: ["gameManager"],
			},
			{
				text: "I still think our current priorities are right for {team}, but I'll give {focus} more attention and see how it goes.",
				archetype: ["offensiveMind", "defensiveMind"],
			},
		],
		refused: [
			{
				text: "I'm not changing the work we've scheduled to accommodate {focus} right now.",
			},
			{
				text: "The staff has identified what {team} needs most. I'm not convinced {focus} should take priority.",
			},
			{
				text: "Based on what we're seeing on film, more work on {focus} isn't our biggest need right now.",
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "I've already allocated the practice periods. I'm not rewriting the schedule around {focus}.",
				archetype: ["gameManager"],
			},
		],
		refusedAnnoyed: [
			{
				text: "We've talked about {focus}. You hired me to run practices, so let me do that.",
				approach: ["insist"],
			},
			{
				text: "I explained why I'm not prioritizing {focus}. I don't appreciate having to defend the same decision twice.",
				approach: ["insist"],
			},
			{
				text: "If you keep overriding me on {focus}, think about what message that sends to my assistants and the players.",
				archetype: ["motivator"],
				approach: ["insist"],
			},
			{
				text: "I'm responsible for getting {team} ready to play. I've decided how much time we're spending on {focus}.",
			},
			{
				text: "My assistants and I put a lot of work into the practice plan. I'm not taking instructions on {focus} from upstairs.",
			},
			{
				text: "I need you to give me a roster I can win with. Let my staff handle {focus}.",
			},
		],
	},
	youngPlayer: {
		agreed: [
			{ text: "I can get {player} into the game plan more this week." },
			{
				text: "I'll expand the rotation for {player} and see how those extra snaps look on film.",
			},
			{
				text: "I've been encouraged by what I've seen from {player}. I think we're ready to increase the workload.",
				archetype: ["teacher"],
			},
			{
				text: "I'll work {player} into a few more packages where we can keep the assignments manageable.",
				archetype: ["gameManager"],
			},
		],
		agreedReluctantly: [
			{
				text: "I'll give {player} some additional snaps. That doesn't mean we're changing the starting lineup.",
			},
			{
				text: "I'll try a larger role for {player} but if the execution suffers, I'm going back to the current rotation.",
			},
			{
				text: "I'll increase the practice reps for {player} first. I want to see the assignments executed before we expand the game-day role.",
				archetype: ["gameManager", "defensiveMind"],
			},
		],
		refused: [
			{
				text: "I don't think {player} is ready for a bigger workload. I'm not putting someone on the field before the staff is comfortable.",
			},
			{
				text: "The guys ahead of {player} have earned their playing time. I don't see a reason to change the rotation yet.",
			},
			{
				text: "I'm sticking with the players I trust to execute the game plan. {player} still has work to do.",
				archetype: ["gameManager"],
			},
			{
				text: "My responsibility is to win the next game. I'm not convinced more snaps for {player} help us do that right now.",
				archetype: ["offensiveMind", "motivator"],
			},
		],
		refusedAnnoyed: [
			{
				text: "We've been over the plan for {player}. I need you to respect my judgment on playing time.",
				approach: ["insist"],
			},
			{
				text: "I set the depth chart. I'm not moving {player} up because the front office asked me to.",
			},
			{
				text: "I've made the decision on {player}. I'm not reopening it every time we meet.",
			},
			{
				text: "I don't know what I'm supposed to tell the rest of the room if {player} gets snaps because the GM demanded it.",
				archetype: ["motivator"],
			},
		],
	},
	scheme: {
		agreed: [
			{
				text: "We can transition to {scheme}. I'll put together an install schedule with the staff.",
			},
			{
				text: "I'll start introducing the core {scheme} concepts at practice and expand the playbook as we get comfortable.",
			},
			{
				text: "I've coached {scheme} before. I know what the install looks like, and I'm comfortable making the change.",
				archetype: ["offensiveMind"],
			},
			{
				text: "We'll teach the fundamentals of {scheme} first and adapt the rest to the personnel we have at {team}.",
				archetype: ["teacher"],
			},
		],
		agreedReluctantly: [
			{
				text: "I'll make the switch to {scheme}, but expect some growing pains while we change terminology and assignments.",
			},
			{
				text: "I'll give {scheme} a shot. My concern is that we don't have the personnel I'd normally want for it.",
			},
			{
				text: "I've spent a lot of time building this offense. I'll move toward {scheme} at your request, but it's not a change I would have made myself.",
				archetype: ["offensiveMind"],
			},
		],
		refused: [
			{
				text: "I can't justify switching to {scheme} with the personnel and preparation time we have.",
			},
			{
				text: "We've built the offense around our players' strengths. I don't think {scheme} is a good fit.",
			},
			{
				text: "I understand what you're asking, but moving to {scheme} would make the offense at {team} less effective in my view.",
				archetype: ["offensiveMind"],
			},
			{
				text: "A switch to {scheme} would create too many problems with execution right now. I'm keeping the current system.",
				archetype: ["gameManager", "defensiveMind"],
			},
		],
		refusedAnnoyed: [
			{
				text: "You hired me to run the offense. I'm not switching to {scheme} because the front office says so.",
			},
			{
				text: "I've explained my concerns about {scheme}. My answer hasn't changed.",
			},
			{
				text: "You keep bringing up {scheme} as if I haven't already evaluated it. We're not making the switch.",
				approach: ["insist"],
			},
			{
				text: "I'm not scrapping an offense my staff has spent months installing just to accommodate {scheme}.",
				archetype: ["offensiveMind"],
			},
		],
	},
	confidence: {
		agreed: [
			{
				text: "I really appreciate that. It matters when the players at {team} know the GM and the coaching staff are together.",
				approach: ["back"],
			},
			{
				text: "It's good for the locker room at {team} to hear we're on the same page. Thank you for that.",
				approach: ["back"],
			},
			{
				text: "We're {record}, and there's still plenty of work to do. I appreciate knowing you've got my back.",
				approach: ["back"],
				form: "winning",
			},
			{
				text: "That means something to the guys at {team}. It helps when they hear a consistent message from the whole organization.",
				approach: ["back"],
				archetype: ["motivator"],
			},
			{
				text: "That's a fair criticism. It's on me to get better football out of {team}.",
				approach: ["challenge"],
			},
			{
				text: "I hear you, and I'll sit down with the staff and make some adjustments at {team} this week.",
				approach: ["challenge"],
			},
			{
				text: "That's fair, so I'll own my part of it and make sure the players at {team} understand what we need to improve.",
				approach: ["challenge"],
				archetype: ["motivator", "teacher"],
			},
		],
		agreedReluctantly: [
			{
				text: "I appreciate the gesture, but ultimately I've got to get results at {team}.",
				approach: ["back"],
			},
			{
				text: "Thanks, but I'd still rather give the people at {team} something to believe in on Sundays.",
				approach: ["back"],
			},
			{
				text: "I'd prefer we keep the attention on what {team} does on the field, but I appreciate the support.",
				approach: ["back"],
				archetype: ["gameManager"],
			},
			{
				text: "I don't agree with how you delivered that, but I'll take the feedback and get back to work at {team}.",
				approach: ["challenge"],
			},
			{
				text: "I see things differently from you, but I'll review what you've raised with the staff at {team}.",
				approach: ["challenge"],
			},
			{
				text: "I'll give your concerns some thought. What we do on the field at {team} is going to matter more than this conversation.",
				approach: ["challenge"],
			},
		],
		refused: [
			{
				text: "I'd rather you didn't issue a statement about my position at {team}. I don't think it's necessary.",
				approach: ["back"],
			},
			{
				text: "A public vote of confidence tends to create more questions about my job at {team} than it answers.",
				approach: ["back"],
			},
			{
				text: "I'm comfortable speaking for the coaching staff at {team}. I don't need a public endorsement.",
				approach: ["back"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "I don't agree with your assessment of what's happening at {team}.",
				approach: ["challenge"],
			},
			{
				text: "I think the players at {team} are responding to what we're asking of them. I don't share your assessment.",
				approach: ["challenge"],
			},
			{
				text: "I respect your role, but I disagree with your judgment about how I'm coaching {team}.",
				approach: ["challenge"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
		],
		refusedAnnoyed: [
			{
				text: "The last thing I need is for everybody at {team} to wonder whether I'm about to be fired. That's what a statement like this invites.",
				approach: ["back"],
			},
			{
				text: "I didn't ask for a public endorsement. It puts me in an awkward position with the players at {team}.",
				approach: ["back"],
			},
			{
				text: "I can answer for my own work at {team}. I'd appreciate it if you stopped trying to speak for me.",
				approach: ["back"],
				archetype: ["offensiveMind", "defensiveMind"],
			},
			{
				text: "The staff at {team} needs the front office behind it right now. I don't appreciate being put on the defensive instead.",
				approach: ["challenge"],
			},
			{
				text: "I've explained how I see things at {team}. I'm not interested in arguing about it again.",
				approach: ["challenge"],
			},
			{
				text: "I expected us to work through problems at {team} together. Coming in here and questioning my leadership isn't helping.",
				approach: ["challenge"],
				archetype: ["motivator"],
			},
		],
	},
};
