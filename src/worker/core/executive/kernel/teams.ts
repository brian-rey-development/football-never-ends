// A team the AI runs, which is every enabled team the user does not control, or all of them for a spectator
export const isActiveAiTeam = (
	team: { tid: number; disabled?: boolean },
	input: { userTids: readonly number[]; spectator: boolean },
) => !team.disabled && (input.spectator || !input.userTids.includes(team.tid));
