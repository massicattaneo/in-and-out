import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { Button } from "./Button";

describe("Button", () => {
  it("renders label and handles click", async () => {
    const onClick = vi.fn();
    const screen = render(() => <Button onClick={onClick}>Book now</Button>);

    const button = screen.getByRole("button", { name: "Book now" });
    await expect.element(button).toBeVisible();
    await button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
