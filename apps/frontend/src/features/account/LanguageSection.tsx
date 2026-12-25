import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { useMessages } from "../../lib/messages";
import styles from "./LanguageSection.module.css";

// The app's language on this device. Until one is chosen, the browser's is used.
export const LanguageSection = () => {
  const { t } = useMessages();
  return (
    <section className={styles.section} aria-labelledby="language-title">
      <h2 id="language-title">{t("language.label")}</h2>
      <p className={styles.hint}>{t("account.languageHint")}</p>
      <div>
        <LanguageSwitcher />
      </div>
    </section>
  );
};
