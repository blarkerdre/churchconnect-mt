// Which Church Unit tabs a person may open, given the church's switched-off features.
// Platform admins always see both. Each tab follows its own switch.
export function churchUnitTabs(disabledFeatures = [], isSuperAdmin = false) {
  const off = disabledFeatures || [];
  const tabs = [];
  if (isSuperAdmin || !off.includes("/attendance")) tabs.push("attendance");
  if (isSuperAdmin || !off.includes("/unit-tasks")) tabs.push("tasks");
  return tabs;
}
