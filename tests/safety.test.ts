import { describe, expect, it } from "vitest";
import { validateRecipientForAssignmentMode } from "@/lib/safety";
import { extractUserClaims, SAMPLE_ANSWERS, SAMPLE_STUDENT_CV } from "@/lib/extract/extractClaims";

describe("Assignment safety & CV claim extraction", () => {
  it("blocks any non-self recipient while ASSIGNMENT_MODE=true", () => {
    const blocked = validateRecipientForAssignmentMode(
      "founder@razorpay.com",
      "student@iitmadras.ac.in",
      true
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toContain("ASSIGNMENT_MODE=true");
  });

  it("blocks sending if user self-email is missing in assignment mode", () => {
    const blocked = validateRecipientForAssignmentMode("student@iitmadras.ac.in", "", true);
    expect(blocked.allowed).toBe(false);
  });

  it("allows test-send strictly to the user's own email address", () => {
    const allowed = validateRecipientForAssignmentMode(
      "Student@IITMadras.ac.in",
      "student@iitmadras.ac.in",
      true
    );
    expect(allowed.allowed).toBe(true);
  });

  it("extracts tagged claims with cv/answers sources from sample student CV", () => {
    const claims = extractUserClaims({
      cvText: SAMPLE_STUDENT_CV,
      answers: SAMPLE_ANSWERS,
    });
    expect(claims.some((c) => c.kind === "education" && c.value.includes("IIT Madras"))).toBe(true);
    expect(claims.some((c) => c.kind === "employer" && c.value.includes("Razorpay"))).toBe(true);
    expect(claims.some((c) => c.kind === "stack" && c.value === "TypeScript")).toBe(true);
    expect(claims.some((c) => c.kind === "city" && c.value === "Pune")).toBe(true);
    expect(claims.every((c) => c.source_url === "cv" || c.source_url === "answers")).toBe(true);
  });
});
