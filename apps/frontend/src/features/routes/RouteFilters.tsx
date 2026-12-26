import {
  FRENCH_GRADES,
  myStatusFilter,
  routeSort,
  type FrenchGrade,
  type MyStatusFilter,
  type RouteSort,
} from "@repo/shared";
import { useId, useState } from "react";
import { useGradeBands } from "../../api/gradeBands";
import { useRouteSetters } from "../../api/routes";
import { SelectField } from "../../components/SelectField";
import { formatNumber, formatPersonName } from "../../lib/format";
import { ascentStatusKey, routeSortKey, useMessages } from "../../lib/messages";
import { gradeRange } from "./gradeRange";
import styles from "./RouteFilters.module.css";
import type { RouteListSearch } from "./routeListSearch";

type RouteFiltersProps = {
  search: RouteListSearch;
  onChange: (search: RouteListSearch) => void;
};

const isGrade = (value: string): value is FrenchGrade => FRENCH_GRADES.some((grade) => grade === value);
const isSort = (value: string): value is RouteSort => routeSort.options.some((sort) => sort === value);
const isMyStatus = (value: string): value is MyStatusFilter => myStatusFilter.options.some((status) => status === value);
const gradeIndex = (grade: FrenchGrade): number => FRENCH_GRADES.indexOf(grade);

// The filters kept behind "More filters"; the rest are always in view.
const PANEL_KEYS = ["gradeFrom", "gradeTo", "setterId", "myStatus"] as const;

export const RouteFilters = ({ search, onChange }: RouteFiltersProps) => {
  const { t } = useMessages();
  const bands = useGradeBands();
  // Only who set a route in the tab in view.
  const setters = useRouteSetters({ withRoutes: search.stripped ? "stripped" : "onWall" });
  const sortId = useId();
  const panelId = useId();
  // A band chip sets the grade range; that range then belongs to the chip, not the panel.
  const activeBand = (bands.data?.items ?? []).find(
    (band) => band.gradeFrom === search.gradeFrom && band.gradeTo === search.gradeTo,
  );
  const panelCount = PANEL_KEYS.filter(
    (key) => search[key] !== undefined && !(activeBand && (key === "gradeFrom" || key === "gradeTo")),
  ).length;
  // Opens by itself when the address already holds one of its filters.
  const [open, setOpen] = useState(panelCount > 0);
  const update = (changes: Partial<RouteListSearch>) => onChange({ ...search, ...changes });
  const gradeOptions = FRENCH_GRADES.map((grade) => ({ value: grade, label: grade }));

  // The range never turns empty: moving one end past the other moves both.
  const setGradeFrom = (value: string) => {
    const gradeFrom = isGrade(value) ? value : undefined;
    const crossed = gradeFrom && search.gradeTo && gradeIndex(gradeFrom) > gradeIndex(search.gradeTo);
    update({ gradeFrom, ...(crossed ? { gradeTo: gradeFrom } : {}) });
  };
  const setGradeTo = (value: string) => {
    const gradeTo = isGrade(value) ? value : undefined;
    const crossed = gradeTo && search.gradeFrom && gradeIndex(gradeTo) < gradeIndex(search.gradeFrom);
    update({ gradeTo, ...(crossed ? { gradeFrom: gradeTo } : {}) });
  };

  const toggleChip = (key: "newOnly" | "hideSent", label: string) => (
    <button
      type="button"
      className={styles.chip}
      aria-pressed={search[key] === true}
      onClick={() => update({ [key]: search[key] ? undefined : true })}
    >
      {label}
    </button>
  );

  return (
    <section className={styles.filters} aria-label={t("routes.filters")}>
      <div className={styles.topRow}>
        <fieldset className={styles.tabs}>
          <legend className={styles.visuallyHidden}>{t("routes.show")}</legend>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={search.stripped !== true}
            onClick={() => update({ stripped: undefined })}
          >
            {t("routes.onWall")}
          </button>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={search.stripped === true}
            onClick={() => update({ stripped: true })}
          >
            {t("routes.stripped")}
          </button>
        </fieldset>
        <div className={styles.sort}>
          <label htmlFor={sortId}>{t("routes.sort")}</label>
          <select
            id={sortId}
            className={styles.sortSelect}
            value={search.sort ?? "newest"}
            onChange={(event) => {
              const sort = event.target.value;
              update({ sort: isSort(sort) && sort !== "newest" ? sort : undefined });
            }}
          >
            {routeSort.options.map((sort) => (
              <option key={sort} value={sort}>
                {t(routeSortKey(sort))}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className={styles.chips}>
        <legend className={styles.visuallyHidden}>{t("routes.filter.quick")}</legend>
        {(bands.data?.items ?? []).map((band) => (
          <button
            key={band.id}
            type="button"
            className={styles.chip}
            aria-pressed={activeBand?.id === band.id}
            aria-label={t("routes.filter.band", { name: band.name, range: gradeRange(band) })}
            onClick={() =>
              update(
                activeBand?.id === band.id
                  ? { gradeFrom: undefined, gradeTo: undefined }
                  : { gradeFrom: band.gradeFrom, gradeTo: band.gradeTo },
              )
            }
          >
            {/* The gym's own band color comes from data, not from the design tokens. */}
            <span className={styles.swatch} style={{ backgroundColor: band.hex }} aria-hidden="true" />
            {band.name}
          </button>
        ))}
        {toggleChip("newOnly", t("routes.filter.newOnlyShort"))}
        {toggleChip("hideSent", t("routes.filter.hideSentShort"))}
        <button
          type="button"
          className={[styles.chip, styles.more].join(" ")}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          {panelCount > 0 ? t("routes.filter.moreCount", { count: formatNumber(panelCount) }) : t("routes.filter.more")}
        </button>
      </fieldset>

      <div id={panelId} className={styles.panel} hidden={!open}>
        <div className={styles.fields}>
          <SelectField
            filter
            label={t("routes.filter.gradeFrom")}
            placeholder={t("routes.filter.anyGrade")}
            value={search.gradeFrom ?? ""}
            onChange={setGradeFrom}
            options={gradeOptions}
          />
          <SelectField
            filter
            label={t("routes.filter.gradeTo")}
            placeholder={t("routes.filter.anyGrade")}
            value={search.gradeTo ?? ""}
            onChange={setGradeTo}
            options={gradeOptions}
          />
          <SelectField
            filter
            label={t("routes.filter.setter")}
            placeholder={t("routes.filter.allSetters")}
            value={search.setterId ?? ""}
            onChange={(setterId) => update({ setterId: setterId === "" ? undefined : setterId })}
            options={(setters.data?.items ?? []).map((setter) => ({ value: setter.id, label: formatPersonName(setter) }))}
          />
          <SelectField
            filter
            label={t("routes.filter.myStatus")}
            placeholder={t("routes.filter.anyStatus")}
            value={search.myStatus ?? ""}
            onChange={(myStatus) => update({ myStatus: isMyStatus(myStatus) ? myStatus : undefined })}
            options={myStatusFilter.options.map((status) => ({
              value: status,
              label: status === "none" ? t("routes.filter.notLogged") : t(ascentStatusKey(status)),
            }))}
          />
        </div>
        {panelCount > 0 ? (
          <button
            type="button"
            className={styles.clear}
            onClick={() => update({ gradeFrom: undefined, gradeTo: undefined, setterId: undefined, myStatus: undefined })}
          >
            {t("routes.filter.clear")}
          </button>
        ) : null}
      </div>
    </section>
  );
};
