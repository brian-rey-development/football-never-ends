// The worker that plays college games ahead is a second instance of the worker bundle, told apart by its name
export const COLLEGE_WORKER_NAME = "college";

// What a page sends beside the league worker's own messages, each with one end of a message channel: "serve" to the worker that plays ahead, "channel" to the league worker
export type CollegeWireMessage = { college: "serve" | "channel" };
