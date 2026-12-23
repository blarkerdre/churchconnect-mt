// Ordinary members cannot select somebody else's record, even if stale UI state exists.
export function pastoralRequestMemberId({ canLogForMember, selectedMember, myMember }) {
  return (canLogForMember ? selectedMember?.id : null) || myMember?.id || null;
}
