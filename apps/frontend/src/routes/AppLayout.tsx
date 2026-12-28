import { toErrorCode } from "@repo/shared/client";
import { Link, Navigate, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import { useAbility, useLogout, useMe } from "../api/auth";
import { Button } from "../components/Button";
import { Logo } from "../components/Logo";
import { useMessages } from "../lib/messages";
import { useWarmUp } from "../lib/useWarmUp";
import styles from "./AppLayout.module.css";
import { Splash } from "../components/Splash";
import { TopProgress } from "../components/TopProgress";

// Every page except login: only for logged-in members.
export const AppLayout = () => {
  const { errorMessage, t } = useMessages();
  const me = useMe();
  const ability = useAbility();
  const logout = useLogout();
  const location = useLocation();
  const navId = useId();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);

  // Opening the menu moves focus to its first link; Escape closes it and
  // returns focus to the button. Going back closes it too, as it covers the page.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    nav.current?.querySelector("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    const onPopState = () => setOpen(false);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", onPopState);
    };
  }, [open]);

  const links = [
    { to: "/members", label: t("nav.members"), show: ability.can("read", "Member") },
    { to: "/groups", label: t("nav.groups"), show: ability.can("read", "Group") },
    { to: "/routes", label: t("nav.routes"), show: ability.can("read", "Route") },
    { to: "/subscriptions", label: t("nav.subscriptions"), show: ability.can("read", "Subscription") },
    { to: "/enrollments", label: t("nav.enrollments"), show: ability.can("read", "EnrollmentRequest") },
    { to: "/settings", label: t("nav.settings"), show: ability.can("read", "Team") },
  ] as const;
  // Settings only redirects, so its first section is loaded instead.
  useWarmUp(links.filter((link) => link.show).map((link) => (link.to === "/settings" ? "/settings/team" : link.to)));

  // Picking a link or tapping beside the menu closes it.
  const close = () => setOpen(false);
  // So does tabbing on into the page, which the menu covers.
  const closeOnLeave = (event: FocusEvent<HTMLElement>) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
      close();
    }
  };

  if (me.isPending) {
    return (
      <main>
        <Splash label={t("auth.checking")} />
      </main>
    );
  }
  if (me.isError) {
    return (
      <main className={styles.main}>
        <p role="alert">{errorMessage(toErrorCode(me.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void me.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </main>
    );
  }
  if (!me.data) {
    // While the router moves to /login this layout can still render once with
    // the new address; redirecting again would nest redirect= endlessly.
    return location.pathname === "/login" ? null : <Navigate to="/login" search={{ redirect: location.href }} replace />;
  }

  const fullName = `${me.data.name} ${me.data.surname}`;
  return (
    <>
      <a
        href="#content"
        className={styles.skip}
        onClick={(event) => {
          // Moves the focus without adding #content to the address.
          event.preventDefault();
          main.current?.focus();
        }}
      >
        {t("nav.skip")}
      </a>
      <TopProgress />
      {open ? <div role="presentation" className={styles.backdrop} data-testid="menu-backdrop" onClick={close} /> : null}
      <header className={styles.header} onBlur={closeOnLeave}>
        <div className={styles.bar}>
          <Link to="/" className={styles.brand}>
            <Logo variant="app" alt={t("app.name")} compact />
          </Link>
          <button
            ref={menuButton}
            type="button"
            className={styles.menuButton}
            aria-expanded={open}
            aria-controls={navId}
            onClick={() => setOpen(!open)}
          >
            {open ? t("nav.closeMenu") : t("nav.menu")}
          </button>
          <nav
            id={navId}
            ref={nav}
            className={styles.nav}
            data-open={open}
            aria-label={t("nav.label")}
          >
            <div className={styles.links}>
              {links
                .filter((link) => link.show)
                .map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={styles.link}
                    activeProps={{ "aria-current": "page" }}
                    onClick={close}
                  >
                    {link.label}
                  </Link>
                ))}
            </div>
            <div className={styles.account}>
              <Link
                to="/account"
                className={[styles.link, styles.accountLink].join(" ")}
                activeProps={{ "aria-current": "page" }}
                aria-label={t("nav.accountOf", { name: fullName })}
                onClick={close}
              >
                {fullName}
              </Link>
              <button
                type="button"
                className={styles.logout}
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
              >
                {t("nav.logout")}
              </button>
            </div>
          </nav>
        </div>
      </header>
      <main ref={main} id="content" tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
    </>
  );
};
