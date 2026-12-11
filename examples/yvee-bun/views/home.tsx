import { underBase } from "../client-config";
export default function HomeView() {
  return (
    <section class="route-card home-card">
      <p class="eyebrow">Bun server · Yvee client</p>
      <h1>Home route</h1>
      <p>
        This page view lives in its own TSX module. Its route imports this view
        and its stylesheet URL.
      </p>
      <a class="route-link" href={underBase("/features")}>Open the features route</a>
    </section>
  );
}
