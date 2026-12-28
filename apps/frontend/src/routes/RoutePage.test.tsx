import type { MeResponse, RouteDetailResponse } from "@repo/shared";
import { ApiError, toIsoDate } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { formatCalendarDate } from "../lib/format";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const trainer: MeResponse = {
  userId: "9",
  name: "Iva",
  surname: "Trainer",
  email: "iva@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};

const route: RouteDetailResponse = {
  id: "1",
  name: "Prvi korak",
  grade: "6b",
  gradeBand: null,
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: { version: "abc.jpg", width: 1200, height: 1600 },
  holdCount: 2,
  sendCount: 0,
  setupProblems: ["noFinish"],
  myBestStatus: null,
  communityGrade: null,
  gradeVotes: 0,
  averageRating: null,
  ratingCount: 0,
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  logCounts: { flash: 0, redpoint: 0 },
  holds: [
    { role: "start", cx: 0.4, cy: 0.9, rx: 0.03, ry: 0.02 },
    { role: "hand", cx: 0.5, cy: 0.5, rx: 0.03, ry: 0.02 },
  ],
};

const otherLog = {
  id: "5",
  user: { id: "2", name: "Petra", surname: "Kovač" },
  status: "redpoint" as const,
  climbedOn: "2026-12-18",
  grade: null,
  rating: 3,
  createdAt: "2026-12-18T10:00:00.000Z",
};

const climber: MeResponse = { ...trainer, userId: "3", name: "Luka", surname: "Babić", role: "climber" };

const otherComment = {
  id: "7",
  user: { id: "2", name: "Petra", surname: "Kovač" },
  text: "The start hold spins",
  createdAt: "2026-12-18T11:00:00.000Z",
};
const climberComment = { ...otherComment, id: "8", user: { id: "3", name: "Luka", surname: "Babić" }, text: "Heel hook helps" };

let me: MeResponse;

beforeEach(() => {
  me = trainer;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (path === "/routes/1/comments" && init?.method === "POST") {
      return { ...otherComment, id: "9", user: route.setter, text: "Tightened it" };
    }
    if (path === "/routes/1/comments") {
      return { items: [climberComment, otherComment] };
    }
    if (path.startsWith("/routes/1/comments/") && init?.method === "DELETE") {
      return undefined;
    }
    if (path === "/routes/1") {
      return route;
    }
    if (path === "/routes/1/logs" && init?.method === "POST") {
      return { ...otherLog, id: "6", user: route.setter, status: "flash" };
    }
    if (path === "/routes/1/logs") {
      return { items: [otherLog] };
    }
    if (path === "/routes/1/holds") {
      return route;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: ["/routes/1"] }) })} />
    </QueryClientProvider>,
  );

const photoLabel = t("route.photoLabel", { title: "Prvi korak" });


describe("RoutePage", () => {
  it("shows the photo with its holds, the details and the logs", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: /Prvi korak/ })).toBeInTheDocument();
    const photo = screen.getByTitle(photoLabel).closest("svg") as SVGSVGElement;
    expect(photo.querySelector('image[href="/api/routes/1/photo?v=abc.jpg"]')).toBeInTheDocument();
    // The clip path keeps one ellipse per hold in color.
    expect(photo.querySelectorAll("clipPath ellipse")).toHaveLength(2);
    expect(screen.getByRole("list", { name: t("route.legend") })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: t("route.setupProblems") })).toHaveTextContent(
      t("routeSetup.problem.noFinish"),
    );
    expect(await screen.findByText("Petra Kovač")).toBeInTheDocument();
  });

  it("switches the photo between highlighted holds and full color", async () => {
    renderPage();
    const highlight = await screen.findByRole("button", { name: t("route.view.highlight") });
    const fullColor = screen.getByRole("button", { name: t("route.view.fullColor") });
    const photo = screen.getByTitle(photoLabel).closest("svg") as SVGSVGElement;
    expect(highlight).toHaveAttribute("aria-pressed", "true");
    expect(photo.querySelector("image")).toHaveAttribute("filter");

    // The small copy stands in until the photo itself has loaded.
    const [preview, full] = photo.querySelectorAll("image");
    expect(preview?.getAttribute("href")).toContain("size=small");
    expect(full?.getAttribute("href")).not.toContain("size=small");
    fireEvent.load(full as SVGImageElement);

    fireEvent.click(fullColor);
    expect(fullColor).toHaveAttribute("aria-pressed", "true");
    expect(photo.querySelectorAll("image")).toHaveLength(1);
    expect(photo.querySelector("image")).not.toHaveAttribute("filter");
    // The holds stay outlined on the color photo.
    expect(photo.querySelectorAll(":scope > g > ellipse")).toHaveLength(2);

    fireEvent.click(highlight);
    expect(photo.querySelector("image")).toHaveAttribute("filter");
  });

  it("lets a trainer post a comment and remove anyone's", async () => {
    renderPage();
    expect(await screen.findByText("The start hold spins")).toBeInTheDocument();
    expect(screen.getByText("Heel hook helps")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(t("routeComment.text")), { target: { value: "  Tightened it  " } });
    fireEvent.click(screen.getByRole("button", { name: t("routeComment.submit") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/routes/1/comments",
        expect.anything(),
        expect.objectContaining({ method: "POST", body: JSON.stringify({ text: "Tightened it" }) }),
      ),
    );
    await waitFor(() => expect(screen.getByLabelText(t("routeComment.text"))).toHaveValue(""));

    fireEvent.click(screen.getByRole("button", { name: t("routeComment.deleteLabel", { name: "Petra Kovač" }) }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes/1/comments/7", expect.anything(), { method: "DELETE" }),
    );
  });

  it("lets a climber remove only their own comment and refuses an empty one", async () => {
    me = climber;
    renderPage();
    expect(await screen.findByText("The start hold spins")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("routeComment.deleteLabel", { name: "Luka Babić" }) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("routeComment.deleteLabel", { name: "Petra Kovač" }) })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("routeComment.submit") }));
    expect(await screen.findByText(t("routeComment.error.text", { max: 1000 }))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/routes/1/comments", expect.anything(), expect.objectContaining({ method: "POST" }));
  });

  it("logs the member's ascent", async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText(t("ascentStatus.flash")));
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/routes/1/logs",
        expect.anything(),
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes/1/logs" && call?.method === "POST") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ status: "flash" });
  });

  it("sends a grade and a rating with a send, and no grade with an attempt", async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText(t("ascentStatus.redpoint")));
    fireEvent.change(screen.getByLabelText(t("routeLog.grade"), { exact: false }), { target: { value: "6c" } });
    fireEvent.click(screen.getByLabelText(t("routeLog.stars", { count: "4" })));
    fireEvent.click(screen.getByLabelText(t("ascentStatus.attempt")));
    expect(screen.queryByLabelText(t("routeLog.grade"), { exact: false })).not.toBeInTheDocument();
    expect(screen.getByText(t("routeLog.attemptPrivate"))).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(t("ascentStatus.redpoint")));
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes/1/logs", expect.anything(), expect.objectContaining({ method: "POST" })),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes/1/logs" && call?.method === "POST") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ status: "redpoint", grade: "6c", rating: 4 });
    expect(await screen.findByText(t("routeLog.saved"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("routeLog.grade"), { exact: false })).toHaveValue("6c");
    expect(screen.getByLabelText(t("routeLog.stars", { count: "4" }))).toBeChecked();
  });

  it("edits the member's send instead of logging the route again", async () => {
    const fallback = fetchMock.getMockImplementation();
    const myLog = { ...otherLog, id: "6", user: { id: me.userId, name: me.name, surname: me.surname }, grade: "6b+" as const, rating: 4 };
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1/logs" && !init?.method
        ? { items: [otherLog, myLog] }
        : path === "/routes/1/logs/6"
          ? { ...myLog, rating: 5 }
          : fallback?.(path, schema, init),
    );
    renderPage();
    await waitFor(() => expect(screen.getByLabelText(t("routeLog.grade"), { exact: false })).toHaveValue("6b+"));
    expect(screen.getByLabelText(t("routeLog.stars", { count: "4" }))).toBeChecked();
    expect(screen.getByText(t("routeLog.editHint"))).toBeInTheDocument();
    expect(screen.queryByLabelText(t("ascentStatus.attempt"))).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(t("routeLog.stars", { count: "5" })));
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submitEdit") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes/1/logs/6", expect.anything(), expect.objectContaining({ method: "PUT" })),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes/1/logs/6" && call?.method === "PUT") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ status: "redpoint", grade: "6b+", rating: 5 });
  });

  it("shows the climbers' grade, the rating and the log statistics", async () => {
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1"
        ? {
            ...route,
            communityGrade: "6b+",
            gradeVotes: 2,
            averageRating: 3.5,
            ratingCount: 2,
            sendCount: 3,
            logCounts: { flash: 1, redpoint: 2 },
          }
        : fallback?.(path, schema, init),
    );
    renderPage();
    const climbersGrade = (await screen.findByText(t("route.communityGrade"))).closest("div") as HTMLElement;
    expect(within(climbersGrade).getByText("6b+")).toBeInTheDocument();
    expect(within(climbersGrade).getByText(t("route.votes", { count: "2" }))).toBeInTheDocument();
    const rating = screen.getByText(t("route.averageRating")).closest("div") as HTMLElement;
    expect(within(rating).getByText(t("route.ratingOutOf", { rating: "3.5" }))).toBeInTheDocument();
    const bars = screen.getByRole("list", { name: t("route.stats.chart") });
    expect(within(bars).getByText(t("route.stats.bar", { status: t("ascentStatus.redpoint"), count: "2" }))).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: t("routeLog.listTitle", { count: "3" }) })).toBeInTheDocument();
    expect(await screen.findByText(t("routeLog.ratingValue", { rating: "3" }))).toBeInTheDocument();
  });

  it("offers a flash only before the member's first log", async () => {
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1" ? { ...route, myBestStatus: "attempt" } : fallback?.(path, schema, init),
    );
    renderPage();
    expect(await screen.findByLabelText(t("ascentStatus.flash"))).toBeDisabled();
    expect(screen.getByText(t("routeLog.flashOnlyFirst"))).toBeInTheDocument();
  });

  it("limits the climb day to between the set day and today", async () => {
    renderPage();
    const day = await screen.findByLabelText(t("routeLog.climbedOn"));
    expect(day).toHaveAttribute("min", "2026-12-17");
    fireEvent.change(day, { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    const range = { min: formatCalendarDate("2026-12-17"), max: formatCalendarDate(toIsoDate(new Date())) };
    expect(await screen.findByText(t("routeLog.error.climbedOnRange", range))).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([path, , init]) => path === "/routes/1/logs" && init?.method === "POST")).toBe(false);
  });

  it("links setters to the edit page instead of editing in place", async () => {
    renderPage();
    const edit = await screen.findByRole("link", { name: t("route.edit") });
    expect(edit).toHaveAttribute("href", "/routes/1/edit");
    expect(screen.queryByRole("button", { name: t("holdEditor.done") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("route.strip") })).not.toBeInTheDocument();
  });

  it("shows the first climbers and the rest on request", async () => {
    const fallback = fetchMock.getMockImplementation();
    const items = ["Ana", "Borna", "Cvita", "Dora"].map((name, index) => ({
      ...otherLog,
      id: String(20 + index),
      user: { id: String(20 + index), name, surname: "Proba" },
    }));
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1/logs" ? { items } : fallback?.(path, schema, init),
    );
    renderPage();
    expect(await screen.findByText("Cvita Proba")).toBeInTheDocument();
    expect(screen.queryByText("Dora Proba")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.showAll") }));
    expect(screen.getByText("Dora Proba")).toBeInTheDocument();
  });

  it("opens the photo on the whole screen and closes it", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.openPhoto", { title: "Prvi korak" }) }));
    const viewer = screen.getByRole("dialog", { name: photoLabel });
    fireEvent.click(within(viewer).getByRole("button", { name: t("holdEditor.zoomIn") }));
    expect(within(viewer).getByText("160%")).toBeInTheDocument();
    fireEvent.click(within(viewer).getByRole("button", { name: t("common.close") }));
    expect(screen.queryByRole("dialog", { name: photoLabel })).not.toBeInTheDocument();
  });

  it("offers no editing of a route that does not exist", async () => {
    fetchMock.mockImplementation(async (path) => {
      if (path === "/me") {
        return me;
      }
      throw new ApiError("NOT_FOUND", 404);
    });
    renderPage();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: t("route.edit") })).not.toBeInTheDocument();
  });

  it("shows the member's own attempts in the log form", async () => {
    const fallback = fetchMock.getMockImplementation();
    const attempt = { ...otherLog, status: "attempt", rating: null, user: { id: me.userId, name: me.name, surname: me.surname } };
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1/logs"
        ? { items: [{ ...attempt, id: "10" }, { ...attempt, id: "11" }, otherLog] }
        : fallback?.(path, schema, init),
    );
    renderPage();
    expect(await screen.findByText(t("routeLog.myAttempts", { count: "2" }))).toBeInTheDocument();
    // The attempts are newer in the list, but who climbed the route comes first.
    const rows = within(screen.getByRole("region", { name: t("routeLog.listTitle", { count: "0" }) })).getAllByRole("listitem");
    expect(rows.find((row) => row.textContent?.includes("Dec"))).toHaveTextContent("Petra Kovač");
  });
});

describe("RoutePage on a phone", () => {
  type Log = Omit<typeof otherLog, "status" | "grade" | "rating"> & {
    status: "flash" | "redpoint" | "attempt";
    grade: string | null;
    rating: number | null;
  };
  let logs: Log[];

  beforeEach(() => {
    document.documentElement.style.setProperty("--breakpoint-narrow", "48rem");
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    logs = [otherLog];
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/routes/1/logs" && init?.method === "POST") {
        const mine: Log = {
          ...otherLog,
          grade: null,
          rating: null,
          ...JSON.parse(String(init.body)),
          id: "6",
          user: { id: me.userId, name: me.name, surname: me.surname },
        };
        logs = [mine, ...logs];
        return mine;
      }
      if (path === "/routes/1/logs/6" && init?.method === "DELETE") {
        logs = logs.filter((log) => log.id !== "6");
        return undefined;
      }
      return path === "/routes/1/logs" ? { items: logs } : fallback?.(path, schema, init);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty("--breakpoint-narrow");
  });

  const bar = async () => within(await screen.findByRole("region", { name: t("routeLog.title") }));

  it("logs a send for today with one tap, then offers a grade and stars", async () => {
    renderPage();
    fireEvent.click((await bar()).getByRole("button", { name: t("ascentStatus.redpoint") }));
    fireEvent.click(await (await bar()).findByRole("button", { name: t("routeLog.addOpinion") }));
    expect(logs[0]).toMatchObject({ status: "redpoint", climbedOn: toIsoDate(new Date()) });

    const popup = screen.getByRole("dialog", { name: t("routeLog.editTitle") });
    expect(within(popup).getByLabelText(t("routeLog.stars", { count: "5" }))).toBeInTheDocument();
    fireEvent.click(within(popup).getByRole("button", { name: t("routeLog.delete") }));
    expect(await (await bar()).findByRole("button", { name: t("ascentStatus.redpoint") })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: t("routeLog.editTitle") })).not.toBeInTheDocument();
  });

  it("undoes an attempt logged by mistake", async () => {
    renderPage();
    fireEvent.click((await bar()).getByRole("button", { name: t("ascentStatus.attempt") }));
    fireEvent.click(await (await bar()).findByRole("button", { name: t("routeLog.undo") }));
    await waitFor(() => expect(logs).toEqual([otherLog]));
    await waitFor(() => expect(screen.queryByText(t("routeLog.attemptSaved"))).not.toBeInTheDocument());
  });

  it("counts the member's own attempts, before and after the send", async () => {
    const mine = { ...otherLog, status: "attempt" as const, rating: null, user: { id: me.userId, name: me.name, surname: me.surname } };
    logs = [{ ...mine, id: "10" }, { ...mine, id: "11" }, otherLog];
    renderPage();
    const counted = await (await bar()).findByRole("button", { name: /Your attempts: 2/ });
    fireEvent.click(counted);
    expect(await (await bar()).findByRole("button", { name: /Your attempts: 3/ })).toBeInTheDocument();
    fireEvent.click((await bar()).getByRole("button", { name: t("ascentStatus.redpoint") }));
    expect(await (await bar()).findByRole("button", { name: t("routeLog.addOpinion") })).toBeInTheDocument();
    expect((await bar()).getByText(t("routeLog.myAttempts", { count: "3" }))).toBeInTheDocument();
  });
});
