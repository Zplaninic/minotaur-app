import { useId } from "react";
import styles from "./Field.module.css";
import { FieldLabel } from "./FieldLabel";
import { FieldMessage } from "./FieldMessage";

// Consecutive options with the same group go into one <optgroup>.
type Option = { value: string; label: string; group?: string };

const toRuns = (options: readonly Option[]): { group: string | undefined; options: Option[] }[] =>
  options.reduce<{ group: string | undefined; options: Option[] }[]>((runs, option) => {
    const last = runs.at(-1);
    if (last && last.group === option.group) {
      last.options.push(option);
    } else {
      runs.push({ group: option.group, options: [option] });
    }
    return runs;
  }, []);

const renderOption = (option: Option) => (
  <option key={option.value} value={option.value}>
    {option.label}
  </option>
);

// showModal() focuses the element with the autofocus property, but React only
// calls focus(), which does nothing while the dialog is still closed. So both:
// the property for a dialog about to open, focus() for one already open.
const focusOnMount = (select: HTMLSelectElement | null) => {
  if (select) {
    select.autofocus = true;
    select.focus();
  }
};

type SelectFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  placeholder: string;
  error?: string | undefined;
  required?: boolean;
  // Filters are never required, so they leave out the "optional" hint.
  filter?: boolean;
  // Takes the focus when it appears, so Enter submits the form around it.
  initialFocus?: boolean;
  disabled?: boolean;
};

export const SelectField = ({
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  required = false,
  filter = false,
  initialFocus = false,
  disabled = false,
}: SelectFieldProps) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={styles.field}>
      <FieldLabel htmlFor={id} label={label} optional={!required && !filter} />
      <select
        ref={initialFocus ? focusOnMount : undefined}
        id={id}
        className={styles.control}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="">{placeholder}</option>
        {toRuns(options).map((run) =>
          run.group === undefined ? (
            run.options.map(renderOption)
          ) : (
            <optgroup key={run.group} label={run.group}>
              {run.options.map(renderOption)}
            </optgroup>
          ),
        )}
      </select>
      <FieldMessage id={errorId} error={error} />
    </div>
  );
};
