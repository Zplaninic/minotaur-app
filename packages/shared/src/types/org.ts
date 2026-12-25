import { z } from "zod";
import { id } from "./common.js";

// Contact name and email are internal and stay out of the response.
export const orgResponse = z.object({
  id,
  name: z.string(),
});
export type OrgResponse = z.infer<typeof orgResponse>;

// The code in the org's signup link, for admins to share.
export const joinCodeResponse = z.object({
  joinCode: z.string(),
});
export type JoinCodeResponse = z.infer<typeof joinCodeResponse>;
