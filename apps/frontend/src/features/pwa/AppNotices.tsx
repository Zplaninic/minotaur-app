import styles from "./AppNotices.module.css";
import { InstallHint } from "./InstallHint";
import { UpdatePrompt } from "./UpdatePrompt";

// Messages about the app itself, floating above every page, the login page included.
export const AppNotices = () => (
  <div className={styles.notices}>
    <UpdatePrompt />
    <InstallHint />
  </div>
);
