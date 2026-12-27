// Registering at a church never grants access to it. The only thing the
// registration form may do is tidy the role/profile rows of someone who
// already has access, registering themselves with their confirmed email.
export function registrationMayTidyAccess(p: {
  emailConfirmed: boolean; emailMatches: boolean; alreadyHasAccess: boolean;
}): boolean {
  return p.emailConfirmed && p.emailMatches && p.alreadyHasAccess;
}
