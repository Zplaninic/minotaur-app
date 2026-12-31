import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAutosave } from "./useAutosave";

const saved = [1];
const changed = [2];

const renderFailedSave = async () => {
  const save = vi.fn<(value: number[]) => Promise<void>>().mockRejectedValueOnce(new Error("offline"));
  save.mockResolvedValue(undefined);
  const hook = renderHook(({ value }) => useAutosave(value, save, { delayMs: 60_000 }), {
    initialProps: { value: saved },
  });
  hook.rerender({ value: changed });
  await act(async () => {
    await hook.result.current.flush();
  });
  expect(hook.result.current.status).toBe("error");
  return { ...hook, save };
};

it("clears a failed save when the value goes back to the saved one", async () => {
  const { result, rerender, save } = await renderFailedSave();

  rerender({ value: saved });
  expect(result.current.status).toBe("idle");
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);

  // The old error does not come back with the next change.
  rerender({ value: [3] });
  expect(result.current.status).toBe("unsaved");
  expect(save).toHaveBeenCalledTimes(1);
});

it("keeps the error while the change is unsaved, and saves it on retry", async () => {
  const { result, save } = await renderFailedSave();

  await act(async () => {
    await result.current.flush();
  });
  expect(result.current.status).toBe("saved");
  expect(save).toHaveBeenLastCalledWith(changed);
});
