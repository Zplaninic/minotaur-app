import type { RouteResponse } from "@repo/shared";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { routePhotoUrl } from "../../api/routes";
import styles from "./RouteThumb.module.css";

type RouteThumbProps = { routeId: string; photo: NonNullable<RouteResponse["photo"]> };

// A route's photo in the list. While its route opens it carries the name of
// the photo there, so the browser grows the one into the other.
export const RouteThumb = ({ routeId, photo }: RouteThumbProps) => {
  const opening = useRouterState({ select: (state) => state.location.pathname === `/routes/${routeId}` });
  const [settled, setSettled] = useState(false);
  return (
    <img
      className={[styles.thumb, settled ? undefined : styles.loading, opening ? styles.opening : undefined]
        .filter(Boolean)
        .join(" ")}
      src={routePhotoUrl(routeId, photo.version, "small")}
      alt=""
      loading="lazy"
      decoding="async"
      width={photo.width}
      height={photo.height}
      onLoad={() => setSettled(true)}
      onError={() => setSettled(true)}
    />
  );
};
