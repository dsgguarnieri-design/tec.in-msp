import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CircleHelp } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useIsDemoMode } from "@/contexts/DemoModeContext";
import TutorialCenter from "./TutorialCenter";
import TutorialOverlay from "./TutorialOverlay";
import { getRoleLabel, getTutorialCatalog } from "./tutorialSteps";

const VERSION = "2";

function storageKey(user) {
  return `sentix_tutorial_${VERSION}_${String(user?.id || user?.email || "anonymous").toLowerCase()}`;
}

function readProgress(user) {
  try { return JSON.parse(window.localStorage.getItem(storageKey(user)) || "{}"); } catch { return {}; }
}

export default function TutorialSystem({ mobile = false, menuItem = false, onMenuAction }) {
  const { user } = useAuth();
  const isDemoMode = useIsDemoMode();
  const navigate = useNavigate();
  const location = useLocation();
  const tours = useMemo(() => getTutorialCatalog(user, isDemoMode), [user, isDemoMode]);
  const [progress, setProgress] = useState(() => readProgress(user));
  const [centerOpen, setCenterOpen] = useState(false);
  const [firstVisit, setFirstVisit] = useState(false);
  const [activeTour, setActiveTour] = useState(null);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const value = readProgress(user);
    setProgress(value);
    if (!value.welcomeSeen) {
      const timer = window.setTimeout(() => { setFirstVisit(true); setCenterOpen(true); }, 900);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [user?.id, user?.email]);

  const persist = useCallback((next) => {
    setProgress(next);
    try { window.localStorage.setItem(storageKey(user), JSON.stringify(next)); } catch {}
  }, [user]);

  const closeCenter = () => {
    persist({ ...progress, welcomeSeen: true });
    setFirstVisit(false);
    setCenterOpen(false);
  };

  const startTour = (tour) => {
    const preparedTour = mobile ? {
      ...tour,
      steps: tour.steps.map((item) => ({
        ...item,
        route: item.route?.replace(/^\/intranet/, "/m"),
        selector: item.selector.startsWith('[data-tour="nav-') || item.selector === '[data-tour="user-menu"]' || item.selector === '[data-tour="demo-mode"]'
          ? '[data-tour="page-content"]'
          : item.selector,
      })),
    } : tour;
    setCenterOpen(false);
    setFirstVisit(false);
    setActiveTour(preparedTour);
    setStepIndex(0);
    const route = preparedTour.steps[0]?.route;
    if (route && route !== location.pathname) navigate(route);
  };

  const goToStep = (index) => {
    const nextStep = activeTour?.steps?.[index];
    if (!nextStep) return;
    setStepIndex(index);
    if (nextStep.route && nextStep.route !== location.pathname) navigate(nextStep.route);
  };

  const finish = () => {
    const completed = Array.from(new Set([...(progress.completed || []), activeTour.id]));
    persist({ ...progress, welcomeSeen: true, completed, lastCompletedAt: new Date().toISOString() });
    setActiveTour(null);
    setCenterOpen(true);
  };

  const openCenter = () => {
    onMenuAction?.();
    setFirstVisit(false);
    setCenterOpen(true);
  };

  return (
    <>
      {menuItem ? (
        <button type="button" onClick={openCenter} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left" data-tour="tutorial-button"><CircleHelp className="h-4 w-4 text-foreground/60" /><span className="text-sm text-foreground">Ajuda e Tutoriais</span></button>
      ) : (
        <button type="button" onClick={openCenter} className={`relative inline-flex items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-secondary hover:text-primary ${mobile ? "p-2" : "p-2"}`} title="Ajuda e Tutoriais" aria-label="Ajuda e Tutoriais" data-tour="tutorial-button"><CircleHelp className={mobile ? "h-5 w-5" : "h-4 w-4"} /></button>
      )}
      <TutorialCenter open={centerOpen} tours={tours} completed={progress.completed || []} roleLabel={getRoleLabel(user)} firstVisit={firstVisit} onStart={startTour} onReset={() => persist({ welcomeSeen: true, completed: [] })} onClose={closeCenter} />
      <TutorialOverlay tour={activeTour} stepIndex={stepIndex} onPrevious={() => goToStep(Math.max(0, stepIndex - 1))} onNext={() => stepIndex === activeTour.steps.length - 1 ? finish() : goToStep(stepIndex + 1)} onClose={() => setActiveTour(null)} />
    </>
  );
}
