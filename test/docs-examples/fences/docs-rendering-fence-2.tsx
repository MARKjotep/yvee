// @docs-example source=docs/rendering.md fence=2 part=main
// @docs-example-body-start
import { ErrorBoundary } from "yvee";

function Profile() {
  return <p>Profile</p>;
}

function ProfilePanel() {
  return (
    <ErrorBoundary
      render={() => <Profile />}
      fallback={(error, reset) => (
        <section role="alert">
          <p>Could not load profile: {String(error)}</p>
          <button on={{ click: () => { void reset(); } }}>Retry</button>
        </section>
      )}
    />
  );
}
// @docs-example-body-end

export {};
