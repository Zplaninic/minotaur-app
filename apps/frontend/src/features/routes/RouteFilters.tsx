import { FRENCH_GRADES, type FrenchGrade } from "@repo/shared";
import { useHoldColors } from "../../api/holdColors";
import { useSectors } from "../../api/sectors";
import { SelectField } from "../../components/SelectField";
import { useMessages } from "../../lib/messages";
import styles from "./RouteFilters.module.css";

export type RouteFilterState = {
  sectorId: string;
  gradeFrom: FrenchGrade | "";
  gradeTo: FrenchGrade | "";
  holdColorId: string;
  newOnly: boolean;
  stripped: boolean;
  hideSent: boolean;
};

export const noRouteFilters: RouteFilterState = {
  sectorId: "",
  gradeFrom: "",
  gradeTo: "",
  holdColorId: "",
  newOnly: false,
  stripped: false,
  hideSent: false,
};

type RouteFiltersProps = {
  filters: RouteFilterState;
  onChange: (filters: RouteFilterState) => void;
};

const isGrade = (value: string): value is FrenchGrade => FRENCH_GRADES.some((grade) => grade === value);

export const RouteFilters = ({ filters, onChange }: RouteFiltersProps) => {
  const { t } = useMessages();
  const sectors = useSectors();
  const holdColors = useHoldColors();
  const update = (changes: Partial<RouteFilterState>) => onChange({ ...filters, ...changes });
  const gradeOptions = FRENCH_GRADES.map((grade) => ({ value: grade, label: grade }));

  const toggle = (key: "newOnly" | "stripped" | "hideSent", label: string) => (
    <label className={styles.toggle}>
      <input type="checkbox" checked={filters[key]} onChange={(event) => update({ [key]: event.target.checked })} />
      {label}
    </label>
  );

  return (
    <section className={styles.filters} aria-label={t("routes.filters")}>
      <div className={styles.fields}>
        <SelectField
          filter
          label={t("routes.filter.sector")}
          placeholder={t("routes.filter.allSectors")}
          value={filters.sectorId}
          onChange={(sectorId) => update({ sectorId })}
          options={(sectors.data?.items ?? []).map((sector) => ({ value: sector.id, label: sector.name }))}
        />
        <SelectField
          filter
          label={t("routes.filter.gradeFrom")}
          placeholder={t("routes.filter.anyGrade")}
          value={filters.gradeFrom}
          onChange={(grade) => update({ gradeFrom: isGrade(grade) ? grade : "" })}
          options={gradeOptions}
        />
        <SelectField
          filter
          label={t("routes.filter.gradeTo")}
          placeholder={t("routes.filter.anyGrade")}
          value={filters.gradeTo}
          onChange={(grade) => update({ gradeTo: isGrade(grade) ? grade : "" })}
          options={gradeOptions}
        />
        <SelectField
          filter
          label={t("routes.filter.holdColor")}
          placeholder={t("routes.filter.allColors")}
          value={filters.holdColorId}
          onChange={(holdColorId) => update({ holdColorId })}
          options={(holdColors.data?.items ?? []).map((color) => ({ value: color.id, label: color.name }))}
        />
      </div>
      <div className={styles.toggles}>
        {toggle("newOnly", t("routes.filter.newOnly"))}
        {toggle("hideSent", t("routes.filter.hideSent"))}
        {toggle("stripped", t("routes.filter.stripped"))}
      </div>
    </section>
  );
};
