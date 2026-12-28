import type { RouteHold } from "@repo/shared";
import { useId, useState, type ReactNode, type Ref, type SVGProps } from "react";
import styles from "./RoutePhoto.module.css";

type RoutePhotoProps = Omit<SVGProps<SVGSVGElement>, "children" | "ref"> & {
  src: string;
  // A small copy, shown until the photo itself has loaded.
  previewSrc?: string;
  width: number;
  height: number;
  holds: readonly RouteHold[];
  label: string;
  // Shows the whole photo in color instead of graying out all but the holds.
  fullColor?: boolean;
  // The route has holds, but they are still loading: the wall is already gray,
  // so it does not change color once they arrive.
  holdsPending?: boolean;
  // Drawn above the holds, in photo pixels: the editor's handles.
  children?: ReactNode;
  ref?: Ref<SVGSVGElement>;
};

// The wall photo with the route's holds in color and everything else in
// grayscale, unless fullColor is set. Without holds the photo shows in color. Coordinates inside are
// photo pixels; holds are stored as shares of the photo's size.
export const RoutePhoto = ({
  src,
  previewSrc,
  width,
  height,
  holds,
  label,
  fullColor = false,
  holdsPending = false,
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
  const highlight = (holds.length > 0 || holdsPending) && !fullColor;
  const [loadedSrc, setLoadedSrc] = useState<string | undefined>();
  const loading = loadedSrc !== src;
  const settled = () => setLoadedSrc(src);

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      className={[styles.photo, loading ? styles.loading : undefined, className].filter(Boolean).join(" ")}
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
      {loading && previewSrc ? (
        <image
          href={previewSrc}
          width={width}
          height={height}
          filter={highlight ? `url(#${grayId})` : undefined}
        />
      ) : null}
      <image
        href={src}
        width={width}
        height={height}
        filter={highlight ? `url(#${grayId})` : undefined}
        onLoad={settled}
        onError={settled}
      />
      {highlight ? (
        <>
          <rect width={width} height={height} className={styles.dim} />
          <image href={loading && previewSrc ? previewSrc : src} width={width} height={height} clipPath={`url(#${clipId})`} className={styles.appear} />
        </>
      ) : null}
      {holds.length > 0 ? (
        <g className={styles.appear}>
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
        </g>
      ) : null}
      {children}
    </svg>
  );
};
