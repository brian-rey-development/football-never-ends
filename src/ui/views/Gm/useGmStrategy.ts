import { useEffect, useState } from "react";
import type { GmEvidence } from "../../../common/executiveEvidenceTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useLocal } from "../../util/local.ts";

export type StrategyState =
	| { status: "loading" }
	| { status: "unknown" }
	| { status: "failed" }
	| { status: "ready"; evidence: GmEvidence };

type Loaded = { eid: number; evidence: GmEvidence | undefined | "failed" };

const stateOf = (eid: number, loaded: Loaded | undefined): StrategyState => {
	if (loaded?.eid !== eid) {
		return { status: "loading" };
	}
	if (loaded.evidence === "failed") {
		return { status: "failed" };
	}
	return loaded.evidence
		? { status: "ready", evidence: loaded.evidence }
		: { status: "unknown" };
};

// Keeps the previous answer for the same GM while a newer one loads, and drops an answer that arrives after the eid changed
export const useGmStrategy = (eid: number): StrategyState => {
	const { season, phase } = useLocal(["season", "phase"]);
	const [loaded, setLoaded] = useState<Loaded>();
	useEffect(() => {
		let current = true;
		const settle = (evidence: Loaded["evidence"]) => {
			if (current) {
				setLoaded({ eid, evidence });
			}
		};
		const load = async () => {
			try {
				settle(await toWorker("main", "getGmStrategy", eid));
			} catch {
				settle("failed");
			}
		};
		void load();
		return () => {
			current = false;
		};
	}, [eid, season, phase]);
	return stateOf(eid, loaded);
};
