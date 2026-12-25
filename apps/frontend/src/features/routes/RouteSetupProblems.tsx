import { MAX_FINISH_HOLDS, MAX_START_HOLDS, type RouteSetupProblem } from "@repo/shared";
import { routeSetupProblemKey, useMessages, type MessageParams } from "../../lib/messages";
import styles from "./RouteSetupProblems.module.css";

const paramsFor = (problem: RouteSetupProblem): MessageParams =>
  problem === "tooManyStarts" ? { max: MAX_START_HOLDS } : problem === "tooManyFinishes" ? { max: MAX_FINISH_HOLDS } : {};

// What the setter still has to do before the route is complete.
export const RouteSetupProblems = ({ id, problems }: { id?: string; problems: readonly RouteSetupProblem[] }) => {
  const { t } = useMessages();
  if (problems.length === 0) {
    return null;
  }
  return (
    <ul id={id} className={styles.problems} aria-label={t("route.setupProblems")}>
      {problems.map((problem) => (
        <li key={problem}>{t(routeSetupProblemKey(problem), paramsFor(problem))}</li>
      ))}
    </ul>
  );
};
