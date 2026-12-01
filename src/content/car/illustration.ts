// Which illustration goes with an option: a car's body style, or the transit icon for "no car".

import type { BodyKind } from "../../components/body-icon.ts";
import { VERSIONS } from "./steps/which.ts";

export function illustrationFor(stepId: string, optionId: string | undefined): BodyKind | undefined {
  if (!optionId) return undefined;
  if (stepId === "whether") return optionId === "nocar" ? "transit" : undefined;
  if (stepId === "which") return VERSIONS.find((v) => v.id === optionId)?.model.body;
  return undefined;
}

/** The body-style question's answers each have an illustration ("any" gets the front view). */
export function bodyAnswerIllustration(answerId: string): BodyKind | undefined {
  return (["sedan", "hatchback", "suv", "truck", "minivan", "any"] as const).find((k) => k === answerId);
}
