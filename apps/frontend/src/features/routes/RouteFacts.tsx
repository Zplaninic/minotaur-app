import type { RouteResponse } from "@repo/shared";
import { formatNumber, formatRating } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./RouteFacts.module.css";

type RouteFactsProps = {
  route: Pick<RouteResponse, "communityGrade" | "gradeVotes" | "averageRating" | "ratingCount">;
};

// What climbers think of the route. Shows only what someone has given.
export const RouteFacts = ({ route }: RouteFactsProps) => {
  const { t } = useMessages();
  if (route.communityGrade === null && route.averageRating === null) {
    return null;
  }
  return (
    <dl className={styles.facts}>
      {route.averageRating === null ? null : (
        <div className={styles.fact}>
          <dt>{t("route.averageRating")}</dt>
          <dd className={styles.value}>{t("route.ratingOutOf", { rating: formatRating(route.averageRating) })}</dd>
          <dd className={styles.note}>{t("route.ratings", { count: formatNumber(route.ratingCount) })}</dd>
        </div>
      )}
      {route.communityGrade === null ? null : (
        <div className={styles.fact}>
          <dt>{t("route.communityGrade")}</dt>
          <dd className={styles.value}>{route.communityGrade}</dd>
          <dd className={styles.note}>{t("route.votes", { count: formatNumber(route.gradeVotes) })}</dd>
        </div>
      )}
    </dl>
  );
};
