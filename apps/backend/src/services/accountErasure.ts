import { deleteUserSessions } from "../auth/sessions.js";
import type { Prisma } from "../generated/prisma/client.js";

// Removes what tells whose an archived account was, for good. Their climbs
// stay, without a name; the email is free to sign up with again.
export const eraseAccount = async (tx: Prisma.TransactionClient, userId: number): Promise<void> => {
  await tx.user.update({
    where: { id: userId },
    data: { name: "", surname: "", email: `erased-${userId}@example.invalid` },
  });
  await tx.login.deleteMany({ where: { userId } });
  await tx.routeComment.deleteMany({ where: { userId } });
  await deleteUserSessions(tx, userId);
};
