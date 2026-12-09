import type { LineTable } from "./types.ts";

export const OWNER_LINES: LineTable = {
	budget: {
		agreed: [
			{
				text: "We're {rank} in {expense} spending. That's not where I want us to be. You've got the money.",
			},
			{
				text: "I've reviewed the budget for {expense}. Go ahead with the increase.",
			},
			{
				text: "We're trying to win a championship at {team}. If more money for {expense} helps us get there, let's spend it.",
				archetype: ["championChaser"],
			},
			{
				text: "I've gone through your projections for {expense}. The increase makes financial sense. Approved.",
				archetype: ["businessman"],
			},
			{
				text: "I want {team} to have the resources to do things properly. I'll approve the increase for {expense}.",
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "At {record}, you've given me a good reason to invest more in {expense}. Go ahead.",
				form: "winning",
			},
		],
		agreedReluctantly: [
			{
				text: "I can give you a little more for {expense}, but I can't give you the full amount.",
			},
			{
				text: "Being {rank} in {expense} spending isn't ideal. I'll authorize a modest increase.",
			},
			{
				text: "I can justify a smaller increase in {expense}. Anything beyond that needs to wait until we review the year-end accounts.",
				archetype: ["businessman"],
			},
			{
				text: "I'll give you some additional money for {expense}. I want to approve how it's allocated.",
				archetype: ["meddler"],
			},
		],
		refused: [
			{
				text: "We're {rank} in {expense} spending. I'm comfortable with that for now.",
			},
			{
				text: "We're {record}. Show me some improvement before you come back asking for more money for {expense}.",
				form: "losing",
			},
			{
				text: "There isn't enough room in the operating budget to increase {expense} right now.",
				archetype: ["businessman"],
			},
			{
				text: "I'm comfortable with what we're spending on {expense}. Let's see what we can do with what we already have.",
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "I've considered the request. The budget for {expense} is staying as it is.",
			},
		],
		refusedAnnoyed: [
			{
				text: "I've set the budget for {expense}. Pushing me isn't going to free up more money.",
				approach: ["insist"],
			},
			{
				text: "The decision on {expense} is final. I need you to work within the budget.",
			},
			{
				text: "It's my responsibility to decide what {team} spends on {expense}. I don't appreciate being pressured into it.",
				archetype: ["meddler"],
			},
			{
				text: "Enough about {expense}. I need to see this staff win games with the resources it's already got.",
				archetype: ["championChaser"],
			},
		],
	},
	patience: {
		agreed: [
			{
				text: "I'm not happy with {record}, but I understand what you're trying to build. I'll give you more time.",
				form: "losing",
			},
			{
				text: "You've got the season to show me what this group at {team} can do. I'm not looking to make changes right now.",
			},
			{
				text: "We've made a commitment to the people running {team}. I'm willing to see it through this season.",
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "Let's finish the season at {team} before we start making decisions about people's jobs.",
			},
			{
				text: "All right. I'm taking you at your word. I expect to see real progress at {team} this year.",
				approach: ["promise"],
			},
		],
		agreedReluctantly: [
			{
				text: "I'll hold off on making changes at {team}, but understand that I'm still concerned.",
			},
			{
				text: "I'll give you some breathing room. We can't keep playing at a {record} pace indefinitely.",
				form: "losing",
			},
			{
				text: "Fine. I'll give you the time, but I'll be paying very close attention to what happens at {team} from here.",
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "I'll let you finish the season at {team}. After that, we're going to have a serious conversation.",
			},
			{
				text: "You have some more time at {team}. I'm not committing to another season of this.",
			},
		],
		refused: [
			{
				text: "I have a responsibility to the people who buy tickets to watch {team}. I can't keep asking them to be patient.",
			},
			{
				text: "We're sitting at {record}. I'm not in a position to give you that assurance.",
				form: "losing",
			},
			{
				text: "I need results at {team} before I'm prepared to make any commitments.",
				archetype: ["championChaser"],
			},
			{
				text: "I'd prefer to give you more time, but given where {team} is right now, I can't make that promise.",
				archetype: ["steward", "familyOwner"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I know what I've been watching at {team}. Asking me for more time without showing me improvement isn't helping.",
			},
			{
				text: "I've given the staff at {team} plenty of latitude. Don't ask me to extend it again.",
			},
			{
				text: "I expected you to come in here with solutions for {team}, not a request for patience.",
			},
			{
				text: "We're {record}. I've heard enough promises. I need something tangible now.",
				form: "losing",
				approach: ["promise"],
			},
		],
	},
	plan: {
		agreed: [
			{
				text: "I'm comfortable with the direction you're taking {team}. You have my support.",
			},
			{
				text: "I'll make sure everyone at {team} understands that ownership is behind this plan.",
			},
			{
				text: "If we're committing to a championship run at {team}, I'll do my part. Tell me what you need.",
				approach: ["contend"],
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "I agree. This is the time for {team} to make a serious push. You have my backing.",
				approach: ["contend"],
			},
			{
				text: "I think we've reached the point where a rebuild at {team} makes sense. Let's get started.",
				approach: ["rebuild"],
			},
			{
				text: "I'd rather invest in the long-term health of {team} than keep paying for short-term fixes. I'm with you.",
				approach: ["rebuild"],
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "At {record}, I think we've earned the right to be aggressive. Let's give ourselves a real chance.",
				approach: ["contend"],
				form: "winning",
			},
			{
				text: "We're {record}. I don't see much sense in trying to preserve this roster. You've got my approval to rebuild.",
				approach: ["rebuild"],
				form: "losing",
			},
		],
		agreedReluctantly: [
			{
				text: "I'll let you pursue this direction at {team}. We're going to evaluate it against what actually happens on the field.",
			},
			{
				text: "I still have reservations about the direction of {team}, but I'm willing to give you a chance to execute it.",
			},
			{
				text: "You've got some time to demonstrate that this is the right approach for {team}. Then we'll review it together.",
				archetype: ["businessman", "steward"],
			},
			{
				text: "I'm going against my first instinct here. I'll approve the plan for {team}, but I want regular updates.",
				archetype: ["meddler", "championChaser"],
			},
		],
		refused: [
			{
				text: "I don't believe a full rebuild is necessary at {team}. I'm not approving it.",
				approach: ["rebuild"],
			},
			{
				text: "I'm not prepared to write off an entire season at {team}. Find a way to improve the roster we have.",
				approach: ["rebuild"],
			},
			{
				text: "I don't think {team} is close enough to justify an aggressive push this year.",
				approach: ["contend"],
			},
			{
				text: "I'm not prepared to mortgage the future of {team} for a roster that isn't there yet.",
				approach: ["contend"],
				archetype: ["businessman", "steward"],
			},
			{
				text: "That's not the direction I want for {team}. You'll need to come back with a different plan.",
				archetype: ["meddler"],
			},
			{
				text: "I'm not signing off on a new direction for {team} today. I need to make my own assessment first.",
			},
		],
		refusedAnnoyed: [
			{
				text: "I have clear expectations for {team}. This proposal doesn't address them, and I'm not going around in circles on it.",
			},
			{
				text: "I own {team}. I'm not going to authorize a direction I fundamentally disagree with.",
				archetype: ["meddler", "championChaser"],
			},
			{
				text: "I want to be clear about what I expect from {team}. I don't appreciate you trying to change the mandate.",
			},
			{
				text: "I've settled on the direction of {team}. I don't know why we're having this conversation.",
			},
		],
	},
	coachJob: {
		agreed: [
			{
				text: "I'm willing to commit to Coach {coach} through the season. You can communicate that to the staff.",
				approach: ["keep"],
			},
			{
				text: "Coach {coach} has my backing at {team} for the rest of the season.",
				approach: ["keep"],
			},
			{
				text: "I'll put an end to the speculation myself. Coach {coach} has the organization's support.",
				approach: ["keep"],
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "Coach {coach} has us at {record}. I see no reason to make a change.",
				approach: ["keep"],
				form: "winning",
			},
			{
				text: "I agree it's time to move on from Coach {coach}. You have my approval.",
				approach: ["fire"],
			},
			{
				text: "If you believe a coaching change is in the best interest of {team}, I'm prepared to back your decision.",
				approach: ["fire"],
			},
			{
				text: "I've had concerns about Coach {coach} myself. Let's make the change.",
				approach: ["fire"],
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "At {record}, I don't see a case for retaining Coach {coach}. Go ahead.",
				approach: ["fire"],
				form: "losing",
			},
		],
		agreedReluctantly: [
			{
				text: "I'll give Coach {coach} more time, but we need to start seeing better football.",
				approach: ["keep"],
			},
			{
				text: "I'll stand behind Coach {coach} until the season ends. I'm making no guarantees beyond that.",
				approach: ["keep"],
			},
			{
				text: "I would have made a change with Coach {coach}, but I'll defer to your judgment at {team} for now.",
				approach: ["keep"],
				archetype: ["championChaser", "businessman"],
			},
			{
				text: "If you're convinced we need to move on from Coach {coach}, I'll approve it. I hope you've thought this through.",
				approach: ["fire"],
			},
			{
				text: "I'll authorize a coaching change at {team}, but I'm not convinced it's the answer.",
				approach: ["fire"],
			},
			{
				text: "Replacing Coach {coach} is going to cost us money I'd rather spend elsewhere. I'll approve it anyway.",
				approach: ["fire"],
				archetype: ["businessman"],
			},
		],
		refused: [
			{
				text: "I'm not prepared to make a commitment to Coach {coach} right now.",
				approach: ["keep"],
			},
			{
				text: "I want to see how Coach {coach} handles the next stretch of games at {team} before I make any assurances.",
				approach: ["keep"],
			},
			{
				text: "I'm not giving Coach {coach} a public vote of confidence when we're {record}.",
				approach: ["keep"],
				form: "losing",
			},
			{
				text: "I'll make my own decision on Coach {coach} at the end of the season.",
				approach: ["keep"],
				archetype: ["meddler"],
			},
			{
				text: "I'm not authorizing the dismissal of Coach {coach}. The coaching staff stays in place.",
				approach: ["fire"],
			},
			{
				text: "Coach {coach} is at {team} for a reason. I haven't seen enough to change my mind.",
				approach: ["fire"],
				archetype: ["meddler", "familyOwner"],
			},
			{
				text: "I don't think replacing Coach {coach} at this point is worth the financial and organizational cost to {team}.",
				approach: ["fire"],
				archetype: ["businessman", "steward"],
			},
		],
		refusedAnnoyed: [
			{
				text: "I'm not making a coaching decision at {team} under pressure. I want to be clear about that.",
			},
			{
				text: "I have my own assessment of Coach {coach}. Stop trying to force a decision out of me.",
			},
			{
				text: "I know where I stand on Coach {coach}. I'm not interested in an argument about it.",
				archetype: ["meddler", "championChaser"],
			},
			{
				text: "My position on Coach {coach} is clear. Let's move on.",
			},
		],
	},
};
