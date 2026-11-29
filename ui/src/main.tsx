import ReactDOM from "react-dom/client";
import "./index.css";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  redirect,
  RouterProvider,
  useRouteError,
} from "react-router-dom";
import { ExclamationTriangleIcon } from "@heroicons/react/16/solid";

import EmptyCard from "@components/EmptyCard";
import NotFoundPage from "@components/NotFoundPage";
import { LocalDevice } from "@/layout/index.pc";
import Card from "@components/Card";
import LocalAuthPage, { DeviceStatus } from "@routes/login_page/index";
import { ThemeProvider } from "@/layout/contexts/ThemeContext";
import PassWordPage from "@routes/password";
import Home from "@/layout";
import OtherSessionRoute from "@/layout/core/other-session";
import LoginLocalRoute from "@routes/login-local";

import api from "./api";
import { DEVICE_API } from "./ui.config";
import Notifications from "./notifications";

// Remember the last few console errors (React Router logs the component stack of a render crash
// there) so the error screen can show them without opening DevTools.
const recentConsoleErrors: string[] = [];
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  try {
    const text = args
      .map(a => {
        if (typeof a === "string") return a;
        const o = a as { componentStack?: string; stack?: string } | null;
        return o?.componentStack ?? o?.stack ?? String(a);
      })
      .join(" ")
      .slice(0, 4000);
    recentConsoleErrors.push(text);
    if (recentConsoleErrors.length > 6) recentConsoleErrors.shift();
  } catch {
    void 0;
  }
  originalConsoleError(...args);
};

export const isOnDevice = true;
export const isInCloud = !isOnDevice;

export async function checkDeviceAuth() {
  const res = await api
    .GET(`${DEVICE_API}/device/status`)
    .then(res => res.json() as Promise<DeviceStatus>);

  if (!res.isSetup) return redirect("/mode");

  const deviceRes = await api.GET(`${DEVICE_API}/device`);
  if (deviceRes.status === 401) return redirect("/login-local");
  if (deviceRes.ok) {
    const device = (await deviceRes.json()) as LocalDevice;
    return { authMode: device.authMode };
  }

  throw new Error("Error fetching device");
}

export async function checkAuth() {
  return checkDeviceAuth();
}

  const router = createBrowserRouter([
    {
      path: "/login-local",
      element: <LoginLocalRoute />,
      action: LoginLocalRoute.action,
      loader: LoginLocalRoute.loader,
    },
    {
      path: "/mode",
      element: <LocalAuthPage />,
      action: LocalAuthPage.action,
    },
    {
      path: "/mode/password",
      element: <PassWordPage />,
      action: PassWordPage.action,
    },
    {
      path: "/",
      errorElement: <ErrorBoundary />,
      element: <Home />,
      loader: Home.loader,
      children: [
        {
          path: "other-session",
          element: <OtherSessionRoute />,
        },
      ]
    },
  ]);

document.addEventListener("DOMContentLoaded", () => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <>

      <ThemeProvider>
        <RouterProvider router={router} />
        <Notifications
          toastOptions={{
            className:
              "rounded-sm border-none bg-white text-black shadow-sm outline-1 outline-slate-800/30",
          }}
          max={2}
        />


      </ThemeProvider>
    </>,
  );
});

function ErrorBoundary() {
  const error = useRouteError();

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-expect-error
  const errorMessage = error?.data?.error?.message || error?.message;
  if (isRouteErrorResponse(error)) {
    if (error.status === 404) return <NotFoundPage />;
  }

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-expect-error
  const errorStack: string = [errorMessage, error?.stack, ...recentConsoleErrors]
    .filter(Boolean)
    .join("\n\n----\n\n");
  const copyDetails = () => {
    void navigator.clipboard?.writeText(errorStack).catch(() => undefined);
  };

  return (
    <div className="h-full w-full">
      <div className="flex h-full items-center justify-center">
        <div className="w-full max-w-2xl">
          <EmptyCard
            IconElm={ExclamationTriangleIcon}
            iconClassName="text-[rgba(29,95,214,1)] dark:text-[rgba(47,111,224,1)]"
            headline="Oh no!"
            description="Something went wrong. Please try again later or contact support"
            BtnElm={
              errorMessage && (
                <Card>
                  <div className="flex items-center font-mono">
                    <div className="flex p-2 text-black dark:text-white">
                      <span className="text-sm">{errorMessage}</span>
                    </div>
                  </div>
                  {errorStack && (
                    <details className="p-2 text-left text-xs text-black dark:text-white">
                      <summary className="cursor-pointer select-none">
                        Technical details (include these in a bug report)
                      </summary>
                      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono">
                        {errorStack}
                      </pre>
                      <button
                        type="button"
                        onClick={copyDetails}
                        className="mt-2 rounded border border-slate-400 px-2 py-1"
                      >
                        Copy details
                      </button>
                    </details>
                  )}
                </Card>
              )
            }
          />
        </div>
      </div>
    </div>
  );
}
