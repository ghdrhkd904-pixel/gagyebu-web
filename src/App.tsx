import { motion } from "motion/react";
import { AppShell } from "./components/layout/AppShell";
import { Spinner } from "./components/ui/basics";
import { FixedPage } from "./features/fixed/FixedPage";
import { HomePage } from "./features/home/HomePage";
import { MonthPage } from "./features/month/MonthPage";
import { Welcome } from "./features/onboarding/Welcome";
import { SettingsPage } from "./features/settings/SettingsPage";
import { TxPage } from "./features/tx/TxPage";
import { useStore } from "./store/AppStore";
import { MonthProvider } from "./store/month";
import { useRoute } from "./store/route";

export default function App() {
  const { data, loading } = useStore();
  const { route } = useRoute();

  if (loading)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="h-10 w-10" />
      </div>
    );
  if (!data) return <Welcome />;
  return (
    <MonthProvider>
      <AppShell route={route}>
        <motion.div key={route} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
          {route === "home" ? (
            <HomePage />
          ) : (
            <div className="mx-auto max-w-[680px]">
              {route === "tx" && <TxPage />}
              {route === "month" && <MonthPage />}
              {route === "fixed" && <FixedPage />}
              {route === "settings" && <SettingsPage />}
            </div>
          )}
        </motion.div>
      </AppShell>
    </MonthProvider>
  );
}
