import {
  FRENCH_GRADES,
  myStatusFilter,
  routeSort,
  type FrenchGrade,
  type MyStatusFilter,
  type RouteSort,
} from "@repo/shared";
import { useHoldColors } from "../../api/holdColors";
import { useRouteSetters } from "../../api/routes";
import { SelectField } from "../../components/SelectField";
import { formatPersonName } from "../../lib/format";
import { ascentStatusKey, routeSortKey, useMessages } from "../../lib/messages";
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

export const RouteFilters = ({ search, onChange }: RouteFiltersProps) => {
  const { t } = useMessages();
  const holdColors = useHoldColors();
  const setters = useRouteSetters();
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

  const toggle = (key: "newOnly" | "hideSent", label: string) => (
    <label className={styles.toggle}>
      <input
        type="checkbox"
        checked={search[key] === true}
        onChange={(event) => update({ [key]: event.target.checked ? true : undefined })}
      />
      {label}
    </label>
  );

  return (
    <section className={styles.filters} aria-label={t("routes.filters")}>
      <fieldset className={styles.tabs}>
        <legend className={styles.legend}>{t("routes.show")}</legend>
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
          label={t("routes.filter.holdColor")}
          placeholder={t("routes.filter.allColors")}
          value={search.holdColorId ?? ""}
          onChange={(holdColorId) => update({ holdColorId: holdColorId === "" ? undefined : holdColorId })}
          options={(holdColors.data?.items ?? []).map((color) => ({ value: color.id, label: color.name }))}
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
        <SelectField
          filter
          label={t("routes.sort")}
          placeholder={t(routeSortKey("newest"))}
          value={search.sort && search.sort !== "newest" ? search.sort : ""}
          onChange={(sort) => update({ sort: isSort(sort) && sort !== "newest" ? sort : undefined })}
          options={routeSort.options
            .filter((sort) => sort !== "newest")
            .map((sort) => ({ value: sort, label: t(routeSortKey(sort)) }))}
        />
      </div>
      <div className={styles.toggles}>
        {toggle("newOnly", t("routes.filter.newOnly"))}
        {toggle("hideSent", t("routes.filter.hideSent"))}
      </div>
    </section>
  );
};
