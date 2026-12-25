import type { RouteHold } from "@repo/shared";
import { useId, type ReactNode, type Ref, type SVGProps } from "react";
import styles from "./RoutePhoto.module.css";

type RoutePhotoProps = Omit<SVGProps<SVGSVGElement>, "children" | "ref"> & {
  src: string;
  width: number;
  height: number;
  holds: readonly RouteHold[];
  label: string;
  // Shows the whole photo in color instead of graying out all but the holds.
  fullColor?: boolean;
  // Drawn above the holds, in photo pixels: the editor's handles.
  children?: ReactNode;
  ref?: Ref<SVGSVGElement>;
};

// The wall photo with the route's holds in color and everything else in
// grayscale, unless fullColor is set. Without holds the photo shows in color. Coordinates inside are
// photo pixels; holds are stored as shares of the photo's size.
export const RoutePhoto = ({
  src,
  width,
  height,
  holds,
  label,
  fullColor = false,
  children,
  ref,
  className,
  ...svgProps
}: RoutePhotoProps) => {
  // useId can contain characters that url(#…) does not accept.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const grayId = `${id}-gray`;
  const clipId = `${id}-holds`;
  const titleId = `${id}-title`;
  const highlight = holds.length > 0 && !fullColor;

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      className={[styles.photo, className].filter(Boolean).join(" ")}
      aria-labelledby={titleId}
      {...svgProps}
    >
      <title id={titleId}>{label}</title>
      <defs>
        <filter id={grayId}>
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <clipPath id={clipId}>
          {holds.map((hold, index) => (
            <ellipse key={index} cx={hold.cx * width} cy={hold.cy * height} rx={hold.rx * width} ry={hold.ry * height} />
          ))}
        </clipPath>
      </defs>
      <image href={src} width={width} height={height} filter={highlight ? `url(#${grayId})` : undefined} />
      {highlight ? (
        <>
          <rect width={width} height={height} className={styles.dim} />
          <image href={src} width={width} height={height} clipPath={`url(#${clipId})`} />
        </>
      ) : null}
      {holds.length > 0 ? (
        <>
          {holds.map((hold, index) => (
            <ellipse
              key={index}
              cx={hold.cx * width}
              cy={hold.cy * height}
              rx={hold.rx * width}
              ry={hold.ry * height}
              className={[styles.outline, styles[hold.role]].join(" ")}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </>
      ) : null}
      {children}
    </svg>
  );
};
