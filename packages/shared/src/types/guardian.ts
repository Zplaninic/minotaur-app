import { z } from "zod";
import { id } from "./common.js";
import { email, personName, phone } from "./person.js";

export const createGuardianBody = z.object({
  name: personName,
  surname: personName.optional(),
  email: email.optional(),
  phone: phone.optional(),
});
export type CreateGuardianBody = z.infer<typeof createGuardianBody>;

export const guardianResponse = z.object({
  id,
  name: z.string(),
  surname: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
});
export type GuardianResponse = z.infer<typeof guardianResponse>;

// A guardian in the guardians list, with the active members they are guardian of.
export const listedGuardianResponse = guardianResponse.extend({
  members: z.array(z.object({ id, name: z.string(), surname: z.string().nullable() })),
});
export type ListedGuardianResponse = z.infer<typeof listedGuardianResponse>;

export const listGuardiansResponse = z.object({
  items: z.array(listedGuardianResponse),
});
export type ListGuardiansResponse = z.infer<typeof listGuardiansResponse>;
