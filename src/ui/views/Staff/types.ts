import type { View } from "@fne/contract";

export type StaffMeetings = NonNullable<View<"staff">["ownerMeetings"]>;
