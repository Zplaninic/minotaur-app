import { MIN_PASSWORD_LENGTH, signupBody } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSignup } from "../../api/auth";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { type MessageKey, useMessages } from "../../lib/messages";
import styles from "./SignupForm.module.css";

type SignupFormProps = {
  joinCode: string;
  onSignedUp: () => void;
};

const fieldErrorKeys: Record<string, MessageKey> = {
  name: "signup.error.name",
  surname: "signup.error.surname",
  email: "signup.error.email",
  password: "signup.error.password",
};

// A climber's own account, in the org of the gym's join code.
export const SignupForm = ({ joinCode, onSignedUp }: SignupFormProps) => {
  const { errorMessage, t } = useMessages();
  const signup = useSignup();
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const input = { joinCode, name, surname, email, password };
  const validation = signupBody.safeParse(input);
  const fieldErrors: Partial<Record<string, string>> = {};
  if (submitted && !validation.success) {
    for (const issue of validation.error.issues) {
      const field = String(issue.path[0]);
      const key = fieldErrorKeys[field];
      if (key) {
        fieldErrors[field] ??= t(key, { min: MIN_PASSWORD_LENGTH });
      }
    }
  }

  const serverCode = signup.error ? toErrorCode(signup.error) : undefined;
  const formError =
    serverCode === "RATE_LIMITED" ? t("signup.error.rateLimited") : serverCode ? errorMessage(serverCode) : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.success) {
      signup.mutate(input, { onSuccess: onSignedUp });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <TextField
        label={t("signup.name")}
        value={name}
        onChange={setName}
        error={fieldErrors["name"]}
        autoComplete="given-name"
        required
      />
      <TextField
        label={t("signup.surname")}
        value={surname}
        onChange={setSurname}
        error={fieldErrors["surname"]}
        autoComplete="family-name"
        required
      />
      <TextField
        label={t("signup.email")}
        type="email"
        value={email}
        onChange={setEmail}
        error={fieldErrors["email"]}
        autoComplete="email"
        required
      />
      <TextField
        label={t("signup.password", { min: MIN_PASSWORD_LENGTH })}
        type={showPassword ? "text" : "password"}
        value={password}
        onChange={setPassword}
        error={fieldErrors["password"]}
        autoComplete="new-password"
        required
      />
      <label className={styles.toggle}>
        <input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />
        {t("login.showPassword")}
      </label>
      {formError ? (
        <p role="alert" className={styles.formError}>
          {formError}
        </p>
      ) : null}
      <Button type="submit" pending={signup.isPending}>
        {signup.isPending ? t("signup.submitting") : t("signup.submit")}
      </Button>
    </form>
  );
};
