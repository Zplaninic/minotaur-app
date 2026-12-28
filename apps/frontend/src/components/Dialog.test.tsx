import { createBrowserHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate as t } from "../lib/messages";
import { Dialog } from "./Dialog";

const Page = () => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <h1>List</h1>
      <Dialog open={open} onClose={() => setOpen(false)} title="Form">
        <label>
          Name <input defaultValue="Ana" />
        </label>
      </Dialog>
    </>
  );
};

const renderPage = async () => {
  // Only the browser's own history tells the popup about Back.
  const history = createBrowserHistory();
  history.replace("/before");
  history.push("/");
  const root = createRootRoute();
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/", component: Page }),
    createRoute({ getParentRoute: () => root, path: "/before", component: () => <h1>Before</h1> }),
  ]);
  render(<RouterProvider router={createRouter({ routeTree, history }) as never} />);
  await screen.findByLabelText("Name");
};

const type = (value: string) => {
  const field = screen.getByLabelText("Name");
  fireEvent.focusIn(field);
  fireEvent.change(field, { target: { value } });
};
const close = () => fireEvent.click(screen.getAllByRole("button", { name: t("common.close") })[0] as HTMLElement);

describe("Dialog", () => {
  beforeEach(renderPage);

  it("closes at once when nothing was edited", () => {
    close();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("closes at once when an edit was undone", () => {
    type("Iva");
    type("Ana");
    close();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("asks before it discards an edit, and keeps it on request", () => {
    type("Iva");
    close();
    fireEvent.click(screen.getByRole("button", { name: t("discard.keep") }));
    expect(screen.queryByText(t("discard.title"))).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Iva");

    close();
    fireEvent.click(screen.getByRole("button", { name: t("discard.confirm") }));
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("closes on Back and stays on the page", async () => {
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByLabelText("Name")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "List" })).toBeInTheDocument();
  });
});
