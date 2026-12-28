import ActionLoader from "./ActionLoader";
import "@fontsource-variable/manrope";
import "@fontsource/anton/latin-400.css";
import "leaflet/dist/leaflet.css";
import "./style.css";
export const metadata = {
  title: "TURF. | Fitness club",
  description: "Train indoors or paint your city on foot or on wheels.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {/* Extensions may add body attributes before React hydrates. */}
      <body suppressHydrationWarning>
        {children}
        <ActionLoader />
      </body>
    </html>
  );
}
