import "@in-and-out/ui/styles.css";
import { CustomerHomePage, CustomerPlatformProvider } from "@in-and-out/customer-ui";

export function App() {
  return (
    <CustomerPlatformProvider adapter={{ platform: "web" }}>
      <CustomerHomePage />
    </CustomerPlatformProvider>
  );
}
