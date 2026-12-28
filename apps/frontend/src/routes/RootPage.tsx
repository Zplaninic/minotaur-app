import { Outlet, useMatches } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMessages } from "../lib/messages";
import { useFocusNewPage } from "../lib/useFocusNewPage";

// Around every page: names it in the browser tab and moves the focus to it.
export const RootPage = () => {
  const { t } = useMessages();
  const title = useMatches({
    // Every page's route has a title, so an address without one matched no page.
    select: (matches) =>
      matches.map((match) => match.staticData.title).findLast((key) => key !== undefined) ?? "notFound.title",
  });
  const appName = t("app.name");
  const documentTitle = title === "app.name" ? appName : `${t(title)} - ${appName}`;

  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);
  useFocusNewPage();

  return <Outlet />;
};
