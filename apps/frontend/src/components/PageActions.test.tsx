import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { translate as t } from "../lib/messages";
import { PageActions } from "./PageActions";

const onPhone = () => {
  document.documentElement.style.setProperty("--breakpoint-narrow", "48rem");
  vi.stubGlobal(
    "matchMedia",
    () =>
      ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
  );
};

afterEach(() => {
  document.documentElement.style.removeProperty("--breakpoint-narrow");
  vi.unstubAllGlobals();
});

const names = () => screen.queryAllByRole("button").map((button) => button.textContent);

describe("PageActions", () => {
  it("shows every action on wide screens", () => {
    render(
      <PageActions primary={<button type="button">Add</button>}>
        <button type="button">Export</button>
      </PageActions>,
    );
    expect(names()).toEqual(["Export", "Add"]);
  });

  it("keeps the other actions behind More on phones", () => {
    onPhone();
    render(
      <PageActions primary={<button type="button">Add</button>}>
        <button type="button">Export</button>
      </PageActions>,
    );
    expect(names()).toEqual(["Add", t("common.more")]);
    fireEvent.click(screen.getByRole("button", { name: t("common.more") }));
    expect(names()).toEqual(["Add", t("common.more"), "Export"]);
  });

  it("has no More when the role has no other actions", () => {
    onPhone();
    render(<PageActions primary={<button type="button">Add</button>}>{null}</PageActions>);
    expect(names()).toEqual(["Add"]);
  });
});
