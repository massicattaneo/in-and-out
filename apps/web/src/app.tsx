import { CustomerPlatformProvider, DesktopHomePage, DesktopShell } from "@in-and-out/customer-ui";

export function App() {
  return (
    <CustomerPlatformProvider adapter={{ platform: "web" }}>
      <DesktopShell>
        <DesktopHomePage />
      </DesktopShell>
    </CustomerPlatformProvider>
  );
}
