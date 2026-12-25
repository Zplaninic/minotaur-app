import type { Db } from "../db/client.js";
import type { UserRole } from "../generated/prisma/client.js";
import { newJoinCode } from "../services/orgs.js";

// One-off: copies accounts from members to users, between the add_users and
// drop_member_roles migrations. Removed once every database has run it.

export type MigrateUsersReport = {
  created: number;
  counts: Record<string, { before: number; after: number }>;
};

const STAFF_ROLES = new Set(["trainer", "admin"]);

export const migrateUsers = async (db: Db, now: Date): Promise<MigrateUsersReport> =>
  db.$transaction(
    async (tx) => {
      const before = {
        logins: await tx.login.count(),
        sessions: await tx.session.count(),
        routeLogs: await tx.routeLog.count(),
        groupOwners: await tx.group.count(),
        routeSetters: await tx.route.count(),
        auditActors: await tx.auditEvent.count({ where: { actorId: { not: null } } }),
      };

      // Every member who can log in, has a staff role, or did something the
      // app keeps a record of needs a user.
      const members = await tx.member.findMany({
        where: {
          user: null,
          OR: [
            { role: { in: ["trainer", "admin"] } },
            { login: { isNot: null } },
            { sessions: { some: {} } },
            { ownedGroups: { some: {} } },
            { setRoutes: { some: {} } },
            { routeLogs: { some: {} } },
            { auditActions: { some: {} } },
          ],
        },
        select: { id: true, orgId: true, name: true, surname: true, email: true, role: true, deletedAt: true, login: { select: { memberId: true } } },
        orderBy: { id: "asc" },
      });

      const missingEmail = members.filter((member) => !member.email).map((member) => member.id);
      if (missingEmail.length > 0) {
        throw new Error(`Members without an email: ${missingEmail.join(", ")}. Add their emails first.`);
      }

      const rows = members.map((member) => {
        const staff = STAFF_ROLES.has(member.role);
        // A former team member keeps their history but cannot log in.
        const active = member.deletedAt === null && (member.login !== null || staff);
        return {
          orgId: member.orgId,
          memberId: member.id,
          name: member.name,
          surname: member.surname,
          // Checked above.
          email: member.email ?? "",
          role: (staff ? member.role : "climber") as UserRole,
          deletedAt: active ? null : now,
        };
      });

      const activeEmails = [
        ...rows.filter((row) => row.deletedAt === null).map((row) => row.email),
        ...(await tx.user.findMany({ where: { deletedAt: null }, select: { email: true } })).map((user) => user.email),
      ];
      const shared = [...new Set(activeEmails.filter((email, index) => activeEmails.indexOf(email) !== index))];
      if (shared.length > 0) {
        throw new Error(`Active accounts would share these emails: ${shared.join(", ")}. Fix them first.`);
      }

      await tx.user.createMany({ data: rows });

      // Runs for every linked user, so a second run fills anything a first run missed.
      const users = await tx.user.findMany({ where: { memberId: { not: null } }, select: { id: true, memberId: true } });
      for (const { id: userId, memberId } of users) {
        if (memberId === null) {
          continue;
        }
        await tx.login.updateMany({ where: { memberId }, data: { userId } });
        await tx.session.updateMany({ where: { memberId }, data: { userId } });
        await tx.routeLog.updateMany({ where: { memberId }, data: { userId } });
        await tx.group.updateMany({ where: { ownerId: memberId }, data: { ownerUserId: userId } });
        await tx.route.updateMany({ where: { setterId: memberId }, data: { setterUserId: userId } });
        await tx.auditEvent.updateMany({ where: { actorId: memberId }, data: { actorUserId: userId } });
      }

      for (const org of await tx.org.findMany({ where: { joinCode: null }, select: { id: true } })) {
        await tx.org.update({ where: { id: org.id }, data: { joinCode: newJoinCode() } });
      }

      const after = {
        logins: await tx.login.count({ where: { userId: { not: null } } }),
        sessions: await tx.session.count({ where: { userId: { not: null } } }),
        routeLogs: await tx.routeLog.count({ where: { userId: { not: null } } }),
        groupOwners: await tx.group.count({ where: { ownerUserId: { not: null } } }),
        routeSetters: await tx.route.count({ where: { setterUserId: { not: null } } }),
        auditActors: await tx.auditEvent.count({ where: { actorUserId: { not: null } } }),
      };

      const counts = Object.fromEntries(
        Object.entries(before).map(([name, count]) => [name, { before: count, after: after[name as keyof typeof after] }]),
      );
      const short = Object.entries(counts).filter(([, count]) => count.before !== count.after);
      if (short.length > 0) {
        throw new Error(`Not everything was copied: ${short.map(([name, count]) => `${name} ${count.after}/${count.before}`).join(", ")}`);
      }
      return { created: rows.length, counts };
    },
    { timeout: 60_000 },
  );
