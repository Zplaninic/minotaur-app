import type { CreateRouteCommentBody, ListRouteCommentsResponse, RouteCommentResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";

const routeCommentSelect = {
  id: true,
  text: true,
  createdAt: true,
  user: { select: { id: true, name: true, surname: true } },
} satisfies Prisma.RouteCommentSelect;

type RouteCommentRow = Prisma.RouteCommentGetPayload<{ select: typeof routeCommentSelect }>;

const toRouteCommentResponse = (comment: RouteCommentRow): RouteCommentResponse => ({
  id: toApiId(comment.id),
  user: { id: toApiId(comment.user.id), name: comment.user.name, surname: comment.user.surname },
  text: comment.text,
  createdAt: comment.createdAt.toISOString(),
});

const requireRoute = async (db: Db, orgId: number, routeId: string): Promise<number> => {
  const id = requireDbId(routeId, "Route not found");
  const route = await db.route.findUnique({ where: { id, orgId }, select: { id: true } });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }
  return id;
};

// Newest first.
export const listRouteComments = async (db: Db, orgId: number, routeId: string): Promise<ListRouteCommentsResponse> => {
  const id = await requireRoute(db, orgId, routeId);
  const comments = await db.routeComment.findMany({
    where: { routeId: id },
    select: routeCommentSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return { items: comments.map(toRouteCommentResponse) };
};

export const createRouteComment = async (
  db: Db,
  actor: Actor,
  routeId: string,
  body: CreateRouteCommentBody,
): Promise<RouteCommentResponse> => {
  const { userId } = actor;
  if (userId === null) {
    throw new AppError("FORBIDDEN", 403, "Only a user can comment");
  }
  const id = await requireRoute(db, actor.orgId, routeId);
  const comment = await db.routeComment.create({
    data: { routeId: id, userId, text: body.text },
    select: routeCommentSelect,
  });
  return toRouteCommentResponse(comment);
};

// Without anyOwner a user removes only their own comments; anyone else's is
// answered as not found.
export const deleteRouteComment = async (
  db: Db,
  actor: Actor,
  routeId: string,
  commentId: string,
  anyOwner: boolean,
): Promise<void> => {
  const id = await requireRoute(db, actor.orgId, routeId);
  const { count } = await db.routeComment.deleteMany({
    where: {
      id: requireDbId(commentId, "Comment not found"),
      routeId: id,
      ...(anyOwner ? {} : { userId: actor.userId ?? -1 }),
    },
  });
  if (count === 0) {
    throw new AppError("NOT_FOUND", 404, "Comment not found");
  }
};
