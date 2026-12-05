/**
 * Assignment safety switch:
 * While ASSIGNMENT_MODE=true, any recipient that is not the user's own test email is refused.
 */

export function isAssignmentModeEnabled(): boolean {
  const raw = process.env.NEXT_PUBLIC_ASSIGNMENT_MODE ?? process.env.ASSIGNMENT_MODE ?? "true";
  return raw.toLowerCase() !== "false";
}

export function getConfiguredTestUserEmail(): string {
  return (
    process.env.NEXT_PUBLIC_USER_TEST_EMAIL ??
    process.env.TEST_USER_EMAIL ??
    ""
  ).trim();
}

export function validateRecipientForAssignmentMode(
  recipient: string,
  userSelfEmail: string,
  assignmentMode = isAssignmentModeEnabled()
): { allowed: boolean; reason?: string } {
  const rec = recipient.trim().toLowerCase();
  const self = userSelfEmail.trim().toLowerCase();

  if (!rec || !rec.includes("@")) {
    return { allowed: false, reason: "Invalid recipient email address." };
  }

  if (!assignmentMode) {
    return { allowed: true };
  }

  if (!self) {
    return {
      allowed: false,
      reason: "ASSIGNMENT_MODE=true requires your own email address to be set before test-sending.",
    };
  }

  if (rec !== self) {
    return {
      allowed: false,
      reason: `Blocked by ASSIGNMENT_MODE=true: real founders cannot be emailed (${recipient} != ${userSelfEmail}).`,
    };
  }

  return { allowed: true };
}
