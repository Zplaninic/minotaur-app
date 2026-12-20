import { FRENCH_GRADES, type RouteResponse } from "@repo/shared";
import { emptyRouteDraft, routeToDraft, toErrorCode, validateRouteDraft, type RouteDraft } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useMe } from "../../api/auth";
import { useHoldColors } from "../../api/holdColors";
import { useRouteSetters, useSaveRoute } from "../../api/routes";
import { useSectors } from "../../api/sectors";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { formatPersonName } from "../../lib/format";
import { routeFieldErrorKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import styles from "./RouteForm.module.css";

type RouteFormProps = {
  // The route to edit; without one the form adds a new route.
  route?: RouteResponse | undefined;
  onCancel: () => void;
  onSaved: (route: RouteResponse) => void;
};

export const RouteForm = ({ route, onCancel, onSaved }: RouteFormProps) => {
  const { errorMessage, t } = useMessages();
  const me = useMe();
  const today = useToday();
  const sectors = useSectors();
  const holdColors = useHoldColors();
  const setters = useRouteSetters();
  const saveRoute = useSaveRoute(route?.id);
  const [draft, setDraft] = useState<RouteDraft>(() =>
    route ? routeToDraft(route) : emptyRouteDraft(me.data?.memberId ?? "", today),
  );
  const [submitted, setSubmitted] = useState(false);

  const validation = validateRouteDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const fieldError = (field: string) => {
    const code = errors[field];
    return code ? t(routeFieldErrorKey(code)) : undefined;
  };
  const formError = saveRoute.error ? errorMessage(toErrorCode(saveRoute.error)) : undefined;
  const update = (changes: Partial<RouteDraft>) => setDraft((current) => ({ ...current, ...changes }));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      saveRoute.mutate(validation.body, { onSuccess: onSaved });
    }
  };

  if (sectors.isPending || holdColors.isPending || setters.isPending) {
    return <LoadingState label={t("routeForm.loading")} />;
  }
  if (sectors.isError || holdColors.isError || setters.isError) {
    const error = sectors.error ?? holdColors.error ?? setters.error;
    return (
      <div className={styles.form}>
        <p role="alert">{errorMessage(toErrorCode(error))}</p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={() => {
              void sectors.refetch();
              void holdColors.refetch();
              void setters.refetch();
            }}
          >
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (sectors.data.items.length === 0) {
    return <p>{t("routeForm.noSectors")}</p>;
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.grid}>
        <SelectField
          label={t("routeForm.sector")}
          placeholder={t("routeForm.sectorPlaceholder")}
          value={draft.sectorId}
          onChange={(sectorId) => update({ sectorId })}
          options={sectors.data.items.map((sector) => ({ value: sector.id, label: sector.name }))}
          error={fieldError("sectorId")}
          required
        />
        <SelectField
          label={t("routeForm.grade")}
          placeholder={t("routeForm.gradePlaceholder")}
          value={draft.grade}
          onChange={(grade) => update({ grade })}
          options={FRENCH_GRADES.map((grade) => ({ value: grade, label: grade }))}
          error={fieldError("grade")}
          required
        />
      </div>
      <TextField
        label={t("routeForm.name")}
        autoComplete="off"
        value={draft.name}
        onChange={(name) => update({ name })}
        error={fieldError("name")}
        optional
      />
      <div className={styles.grid}>
        <SelectField
          label={t("routeForm.holdColor")}
          placeholder={t("routeForm.holdColorNone")}
          value={draft.holdColorId}
          onChange={(holdColorId) => update({ holdColorId })}
          options={holdColors.data.items.map((color) => ({ value: color.id, label: color.name }))}
        />
        <SelectField
          label={t("routeForm.setter")}
          placeholder={t("routeForm.setterPlaceholder")}
          value={draft.setterId}
          onChange={(setterId) => update({ setterId })}
          options={setters.data.items.map((setter) => ({ value: setter.id, label: formatPersonName(setter) }))}
          error={fieldError("setterId")}
          required
        />
      </div>
      <div className={styles.grid}>
        <TextField
          label={t("routeForm.setOn")}
          type="date"
          value={draft.setOn}
          onChange={(setOn) => update({ setOn })}
          error={fieldError("setOn")}
          required
        />
      </div>

      {formError ? (
        <p role="alert" className={styles.formError}>
          {formError}
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={saveRoute.isPending}>
          {saveRoute.isPending ? t("routeForm.submitting") : t("routeForm.submit")}
        </Button>
      </div>
    </form>
  );
};
