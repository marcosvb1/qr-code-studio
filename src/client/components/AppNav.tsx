import { Link, useRouterState } from "@tanstack/react-router";

const LINK =
  "text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:font-medium data-[status=active]:text-foreground";

/** The app's pages, in the AppShell bar. */
export function AppNav() {
  const isAdmin = useRouterState({
    select: (state) => {
      const root = state.matches[0]?.loaderData;
      return Boolean(root && "isAdmin" in root && root.isAdmin);
    },
  });
  return (
    <nav className="flex items-center gap-4">
      <Link to="/" className={LINK} activeOptions={{ exact: true }}>
        Codes
      </Link>
      <Link to="/stats" search={{ code: undefined, days: 30 }} className={LINK}>
        Statistics
      </Link>
      {isAdmin ? (
        <Link to="/admin" className={LINK}>
          Admin
        </Link>
      ) : null}
    </nav>
  );
}
