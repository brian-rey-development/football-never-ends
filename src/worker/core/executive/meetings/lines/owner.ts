import type { LineTable } from "./types.ts";

export const OWNER_LINES: LineTable = {
	budget: {
		agreed: [
			{
				text: "We rank {rank} in {expense} spending and that is too low for this club. I approved the increase.",
			},
			{
				text: "I looked at the {expense} budget again and I am raising it this year.",
			},
			{
				text: "I want {team} to win now and that costs money. You have more for {expense}.",
				archetype: ["championChaser"],
			},
			{
				text: "The {expense} numbers hold up on paper so I approved the increase.",
				archetype: ["businessman"],
			},
			{
				text: "I think {team} can carry more spending on {expense} so I said yes.",
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "At {record} the team has earned some trust. I approved more for {expense}.",
				form: "winning",
			},
		],
		agreedReluctantly: [
			{
				text: "I will add some money to {expense} but not what you asked for.",
			},
			{
				text: "We sit {rank} in {expense} spending so I will move it up a little.",
			},
			{
				text: "Every dollar on {expense} comes off the profit line. I will allow a smaller increase and look at it again after the season.",
				archetype: ["businessman"],
			},
			{
				text: "I will allow a smaller increase for {expense} this year. I want to see where the money goes.",
				archetype: ["meddler"],
			},
		],
		refused: [
			{
				text: "We rank {rank} in {expense} spending and I am leaving it there this year.",
			},
			{
				text: "We are {record} and I am not putting more money into {expense} until that changes.",
				form: "losing",
			},
			{
				text: "The {expense} budget stays where it is because the books will not carry more.",
				archetype: ["businessman"],
			},
			{
				text: "I would rather leave {expense} where it is and let the roster work.",
				archetype: ["steward", "familyOwner"],
			},
			{ text: "I looked at {expense} and I am not changing it this year." },
		],
		refusedAnnoyed: [
			{
				text: "I already told you where {expense} stands and you pushed anyway. It stays where it is.",
				approach: ["insist"],
			},
			{
				text: "We will not talk about {expense} again this season. I made my decision.",
			},
			{
				text: "I decide how {team} spends money on {expense} and I do not like being pushed.",
				archetype: ["meddler"],
			},
			{
				text: "Pushing me on {expense} will not change the number. I expect wins from this staff first.",
				archetype: ["championChaser"],
			},
		],
	},
	patience: {
		agreed: [
			{
				text: "I can give this team more time. {record} is not what I wanted but I see the plan.",
				form: "losing",
			},
			{
				text: "I will not push the front office this season. I want to see what {team} does with the time.",
			},
			{
				text: "I can wait through this season. {team} has not earned a change yet and I will not make one.",
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "I will let {team} play this season out before I judge anyone.",
			},
			{
				text: "You have my patience for this year and I expect {team} to show progress for it.",
				approach: ["promise"],
			},
		],
		agreedReluctantly: [
			{
				text: "I will hold off on changes at {team} for now but my patience is not unlimited.",
			},
			{
				text: "I will give you the time. {record} will not hold up much longer though.",
				form: "losing",
			},
			{
				text: "I will wait but I am watching every game {team} plays from here.",
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "I will give {team} the rest of this season and then I decide.",
			},
			{
				text: "I can wait a little longer on {team} but I will not wait through another year like this.",
			},
		],
		refused: [
			{ text: "I cannot ask the fans of {team} to wait any longer than this." },
			{
				text: "At {record} I do not have the room to give you more time.",
				form: "losing",
			},
			{
				text: "I am not promising anything about {team} before I see results.",
				archetype: ["championChaser"],
			},
			{
				text: "I want to give you more time and I cannot justify it with where {team} stands.",
				archetype: ["steward", "familyOwner"],
			},
		],
		refusedAnnoyed: [
			{
				text: "Asking me to wait again after what {team} has shown me does not help your case.",
			},
			{
				text: "I have been patient with {team} and I will not be asked again this season.",
			},
			{
				text: "I expected the front office to know better than to ask me for more time on {team}.",
			},
			{
				text: "You are asking me to ignore {record} and I will not do that.",
				form: "losing",
				approach: ["promise"],
			},
		],
	},
	plan: {
		agreed: [
			{
				text: "I like the plan and I will back {team} on it through the season.",
			},
			{
				text: "I will tell the staff that the plan for {team} has my support.",
			},
			{
				text: "If {team} goes all in I will support it with my own decisions too.",
				approach: ["contend"],
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "A push to win this year fits what I expect from {team} and I will back it.",
				approach: ["contend"],
			},
			{
				text: "A rebuild is the honest answer for {team} right now and I will back it.",
				approach: ["rebuild"],
			},
			{
				text: "I would rather see {team} build properly than patch it and I will back the plan.",
				approach: ["rebuild"],
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "I looked at {record} and I agree the club should go for it.",
				approach: ["contend"],
				form: "winning",
			},
			{
				text: "I looked at {record} and I agree this roster needs to start over.",
				approach: ["rebuild"],
				form: "losing",
			},
		],
		agreedReluctantly: [
			{
				text: "I will go along with your plan for {team} this year and I will judge it by the results.",
			},
			{
				text: "I am not fully convinced about the plan for {team} but I will let you try it.",
			},
			{
				text: "I will allow it for one season and then we sit down again about {team}.",
				archetype: ["businessman", "steward"],
			},
			{
				text: "I did not expect to say yes to this plan for {team} and I want it watched closely.",
				archetype: ["meddler", "championChaser"],
			},
		],
		refused: [
			{
				text: "I do not think a rebuild is right for {team} and I will not sign off on one.",
				approach: ["rebuild"],
			},
			{
				text: "I will not tell the fans of {team} that this season does not count.",
				approach: ["rebuild"],
			},
			{
				text: "I do not see a contender in {team} yet and I will not pretend otherwise.",
				approach: ["contend"],
			},
			{
				text: "Going all in with this roster would cost {team} more than it could win.",
				approach: ["contend"],
				archetype: ["businessman", "steward"],
			},
			{
				text: "I have my own idea of where {team} is going and your plan does not match it.",
				archetype: ["meddler"],
			},
			{
				text: "I will think about the direction of {team} on my own and tell you what I decide.",
			},
		],
		refusedAnnoyed: [
			{
				text: "You came in with a plan for {team} that ignores what I expect and I will not hear it again.",
			},
			{
				text: "I set the direction for {team} and I do not take it from the front office.",
				archetype: ["meddler", "championChaser"],
			},
			{ text: "Do not bring me a plan for {team} that I did not ask for." },
			{
				text: "I already told you what I think about the plan for {team} and I do not enjoy repeating it.",
			},
		],
	},
	coachJob: {
		agreed: [
			{
				text: "I will stand by Coach {coach} this season and I will say so.",
				approach: ["keep"],
			},
			{
				text: "Coach {coach} has my support for the rest of the year at {team}.",
				approach: ["keep"],
			},
			{
				text: "I will tell the press that Coach {coach} is staying and that is the end of it.",
				approach: ["keep"],
				archetype: ["steward", "familyOwner"],
			},
			{
				text: "Coach {coach} has done enough at {record} to keep the job.",
				approach: ["keep"],
				form: "winning",
			},
			{
				text: "I agree that Coach {coach} has to go and I will not stand in your way.",
				approach: ["fire"],
			},
			{
				text: "A change at head coach is your call and I will back it for {team}.",
				approach: ["fire"],
			},
			{
				text: "I have been thinking about Coach {coach} too and you have my approval.",
				approach: ["fire"],
				archetype: ["championChaser", "meddler"],
			},
			{
				text: "{record} is not good enough for Coach {coach} to stay so you have my approval.",
				approach: ["fire"],
				form: "losing",
			},
		],
		agreedReluctantly: [
			{
				text: "I will keep Coach {coach} for now but the results have to come soon.",
				approach: ["keep"],
			},
			{
				text: "I will stand by Coach {coach} through this season and no further without a reason.",
				approach: ["keep"],
			},
			{
				text: "I would have moved on from Coach {coach} but I will let it ride at {team}.",
				approach: ["keep"],
				archetype: ["championChaser", "businessman"],
			},
			{
				text: "You can let Coach {coach} go if you must. I will not argue but I will remember it.",
				approach: ["fire"],
			},
			{
				text: "I will go along with a change at head coach on {team} this once.",
				approach: ["fire"],
			},
			{
				text: "I do not like paying to replace Coach {coach} but I will approve it.",
				approach: ["fire"],
				archetype: ["businessman"],
			},
		],
		refused: [
			{
				text: "I am not ready to back Coach {coach} and I will tell you when that changes.",
				approach: ["keep"],
			},
			{
				text: "I will not commit to Coach {coach} before I see how {team} plays the next month.",
				approach: ["keep"],
			},
			{
				text: "I will not put my name behind Coach {coach} at {record}.",
				approach: ["keep"],
				form: "losing",
			},
			{
				text: "I will decide what happens with Coach {coach} myself when the season is over.",
				approach: ["keep"],
				archetype: ["meddler"],
			},
			{
				text: "Coach {coach} stays and I will not approve a change at head coach.",
				approach: ["fire"],
			},
			{
				text: "I hired Coach {coach} for a reason and {team} has not given me a reason to undo it.",
				approach: ["fire"],
				archetype: ["meddler", "familyOwner"],
			},
			{
				text: "Firing Coach {coach} mid-stream costs {team} more than it saves.",
				approach: ["fire"],
				archetype: ["businessman", "steward"],
			},
		],
		refusedAnnoyed: [
			{
				text: "You are asking me to make a decision about {team} that I will not make and I resent being asked.",
			},
			{
				text: "Coach {coach} is my business as much as yours and I will not be pushed on it.",
			},
			{
				text: "I made my position on Coach {coach} clear and I do not like repeating it.",
				archetype: ["meddler", "championChaser"],
			},
			{
				text: "I will not discuss Coach {coach} with you again this year.",
			},
		],
	},
};
