import type { CareerApplicationResponse, PublicCenter } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopCareersPage } from "./DesktopCareersPage";
import { DesktopShell } from "./DesktopShell";

const CENTERS: PublicCenter[] = [
  {
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre, 11",
    phone: "951 131 460",
    mobile: "633 909 103",
    rooms: ["Cera"],
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
    weeklyHours: [],
  },
];

describe("DesktopCareersPage", () => {
  it("validates file types, translates ES/EN routes, and submits multipart form with uploaded CV", async () => {
    const submitApplication = vi.fn(
      async (formData: FormData): Promise<CareerApplicationResponse> => {
        const cv = formData.get("cv") as File;
        return {
          id: "APP-12345678",
          submitted: true,
          name: String(formData.get("name")),
          fileName: cv.name,
          fileSize: cv.size,
        };
      },
    );

    const history = createMemoryHistory();
    history.set({ value: "/es/trabaja-con-nosotros" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialCenters={CENTERS}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/trabaja-con-nosotros"
          component={() => <DesktopCareersPage submitApplication={submitApplication} />}
        />
        <Route
          path="/en/work-with-us"
          component={() => <DesktopCareersPage submitApplication={submitApplication} />}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Trabaja con nosotros/i }))
      .toBeVisible();

    // Switch ES -> EN updates route & headings
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toContain("/en/work-with-us");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Work with us/i }))
      .toBeVisible();

    // Fill fields and submit without CV -> shows validation error
    await screen.getByLabelText(/Full name/i).fill("Laura Gómez");
    await screen.getByLabelText(/Email address/i).fill("laura@example.com");
    await screen.getByLabelText(/Phone number/i).fill("600123456");
    await screen.getByRole("button", { name: /Submit application/i }).click();
    await expect.element(screen.getByRole("alert")).toHaveTextContent(/attach your CV/i);

    // Upload invalid extension -> rejected client-side
    const fileInput = document.getElementById("careers-cv") as HTMLInputElement;
    const badTransfer = new DataTransfer();
    badTransfer.items.add(new File(["plain"], "notes.txt", { type: "text/plain" }));
    fileInput.files = badTransfer.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    await expect.element(screen.getByRole("alert")).toHaveTextContent(/Only PDF, DOC, or DOCX/i);

    // Upload valid PDF CV and submit
    const validTransfer = new DataTransfer();
    validTransfer.items.add(
      new File(["%PDF-1.4 sample cv"], "laura-cv.pdf", { type: "application/pdf" }),
    );
    fileInput.files = validTransfer.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));

    await expect.element(screen.getByText("laura-cv.pdf")).toBeVisible();
    await screen.getByRole("button", { name: /Submit application/i }).click();

    expect(submitApplication).toHaveBeenCalledTimes(1);
    const sentForm = submitApplication.mock.calls[0]![0];
    expect(sentForm.get("name")).toBe("Laura Gómez");
    expect(sentForm.get("locale")).toBe("en");
    expect((sentForm.get("cv") as File).name).toBe("laura-cv.pdf");

    await expect.element(screen.getByText(/Application received!/i)).toBeVisible();
    await expect.element(screen.getByText(/laura-cv\.pdf/i)).toBeVisible();
  });
});
