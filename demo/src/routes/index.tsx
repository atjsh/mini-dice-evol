import { createFileRoute } from "@tanstack/react-router";
import { Bell, Settings2, Trophy, Wallet } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ThrowController } from "../dice/controller.ts";
import type { PlayBounds } from "../dice/effect.ts";
import type { Face } from "../dice/faces.ts";
import type { Pose } from "../dice/physics/plan.ts";
import { DiceOverlay } from "../dice/stage/DiceOverlay.tsx";
import { DiceRollBar } from "../dice/stage/DiceRollBar.tsx";
import { createHold } from "../dice/stage/hold.ts";
import type { ClientProjector, ShrinkAnim } from "../dice/stage/Scene3D.tsx";
import { useGame } from "../game/useGame.ts";
import { useI18n } from "../i18n/I18n.tsx";
import { useReducedMotion, useSettings } from "../settings.ts";
import { Badge } from "../ui-kit/components/badge.tsx";
import { Button } from "../ui-kit/components/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../ui-kit/components/sheet.tsx";
import { ThemePicker } from "../ui-kit/components/theme-picker.tsx";
import { Feed } from "../ui/Feed.tsx";
import { MapStatusBar } from "../ui/MapStatusBar.tsx";
import { NotificationsSheet } from "../ui/NotificationsSheet.tsx";
import { RankingSheet } from "../ui/RankingSheet.tsx";
import { SettingsPanel } from "../ui/SettingsPanel.tsx";
import { CashTicker, SidebarContent } from "../ui/Sidebar.tsx";
import { Wordmark } from "../ui/Wordmark.tsx";

const SHOWCASE_MS = 420;
const SHRINK_MS = 540;

function MiniDiceGame() {
  const { t } = useI18n();
  const settings = useSettings();
  const reduced = useReducedMotion();
  const controller = useMemo(() => new ThrowController(), []);
  const game = useGame();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [restFaces, setRestFaces] = useState<[Face, Face]>([5, 3]);
  const [restPose, setRestPose] = useState<[Pose, Pose] | null>(null);
  const [visibleIdle, setVisibleIdle] = useState(false);
  const [pendingRevealId, setPendingRevealId] = useState<string | null>(null);

  const playPaneRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const mobileHeaderRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef(createHold());
  const boundsRef = useRef<PlayBounds>({
    kind: "rect",
    minX: -4,
    maxX: 4,
    minZ: -4,
    maxZ: 3.5,
  });
  const projectorRef = useRef<ClientProjector | null>(null);
  const shrinkTargetRef = useRef<ShrinkAnim | null>(null);
  const shrinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dockInsetPx, setDockInsetPx] = useState(160);
  const [topInsetPx, setTopInsetPx] = useState(12);

  useLayoutEffect(() => {
    const measure = () => {
      if (dockRef.current) setDockInsetPx(dockRef.current.offsetHeight);
      if (mobileHeaderRef.current)
        setTopInsetPx(mobileHeaderRef.current.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (dockRef.current) ro.observe(dockRef.current);
    if (mobileHeaderRef.current) ro.observe(mobileHeaderRef.current);
    return () => ro.disconnect();
  }, []);

  const cancelShrink = useCallback(() => {
    if (shrinkTimerRef.current) {
      clearTimeout(shrinkTimerRef.current);
      shrinkTimerRef.current = null;
    }
    if (shrinkTargetRef.current) {
      shrinkTargetRef.current.active = false;
      shrinkTargetRef.current = null;
    }
    setPendingRevealId(null);
    setVisibleIdle(false);
  }, []);

  useEffect(() => cancelShrink, [cancelShrink]);

  const handleLanded = useCallback(
    (faces: [Face, Face], landedPose: [Pose, Pose] | null) => {
      cancelShrink();
      setRestFaces(faces);
      setRestPose(landedPose);
      const bubbleId = game.onLanded(faces);

      if (reduced || !landedPose) {
        setVisibleIdle(false);
        setPendingRevealId(null);
        return;
      }

      setPendingRevealId(bubbleId);
      setVisibleIdle(true);

      shrinkTimerRef.current = setTimeout(() => {
        shrinkTimerRef.current = null;
        const getTargets = (): [DOMRect, DOMRect] | null => {
          const a = document.querySelector(`[data-die-slot="${bubbleId}-0"]`);
          const b = document.querySelector(`[data-die-slot="${bubbleId}-1"]`);
          if (!a || !b) return null;
          return [a.getBoundingClientRect(), b.getBoundingClientRect()];
        };
        if (!getTargets()) {
          setPendingRevealId(null);
          setVisibleIdle(false);
          return;
        }
        shrinkTargetRef.current = {
          active: true,
          startedAt: performance.now(),
          durationMs: SHRINK_MS,
          from: landedPose,
          faces,
          getTargets,
          onReveal: () => {
            setPendingRevealId(null);
          },
          onComplete: () => {
            shrinkTargetRef.current = null;
            setPendingRevealId(null);
            setVisibleIdle(false);
          },
        };
        // Safety fallback so 2D dice slots always reveal even if tab is backgrounded.
        shrinkTimerRef.current = setTimeout(() => {
          shrinkTimerRef.current = null;
          setPendingRevealId(null);
          setVisibleIdle(false);
        }, SHRINK_MS + 300);
      }, SHOWCASE_MS);
    },
    [cancelShrink, game, reduced],
  );

  const openNotifications = () => {
    game.markAllRead();
    setNotificationsOpen(true);
    setSidebarOpen(false);
  };

  const openRanking = () => {
    setRankingOpen(true);
    setSidebarOpen(false);
  };

  const openSettings = () => {
    setSettingsOpen(true);
    setSidebarOpen(false);
  };

  const handleReset = () => {
    cancelShrink();
    game.reset();
    setSidebarOpen(false);
  };

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-background text-foreground">
      {/* Desktop V1 Left Sidebar */}
      <aside className="hidden h-full w-80 shrink-0 flex-col border-r border-border bg-muted/45 p-4 md:flex lg:w-96 dark:bg-black">
        <SidebarContent
          cash={game.cash}
          stock={game.stock}
          stockValue={game.stockValue}
          totalAssets={game.totalAssets}
          startedAt={game.startedAt}
          unreadCount={game.unreadCount}
          onOpenRanking={openRanking}
          onOpenNotifications={openNotifications}
          onOpenSettings={openSettings}
          onReset={handleReset}
        />
      </aside>

      {/* Right / Main Play Pane: Chat Feed + Sticky Dock + Full-Bleed 3D Dice Overlay */}
      <main
        ref={playPaneRef}
        className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-background dark:bg-black"
      >
        {/* Mobile Sticky Top Header */}
        <header
          ref={mobileHeaderRef}
          className="z-20 flex items-center justify-between border-b border-border bg-background/80 px-4 py-2.5 backdrop-blur-lg md:hidden dark:bg-black/75"
        >
          <Wordmark size="sm" />
          <div className="flex items-center gap-1">
            <ThemePicker />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={openSettings}
              aria-label={t("sidebar.settings")}
            >
              <Settings2 />
            </Button>
          </div>
        </header>

        {/* Layer 0: Scrollable V1 Chat Feed */}
        <div className="min-h-0 flex-1">
          <Feed
            items={game.feed}
            debug={settings.debug}
            pendingRevealId={pendingRevealId}
            dockInsetPx={dockInsetPx}
            onUserScroll={pendingRevealId ? cancelShrink : undefined}
          />
        </div>

        {/* Layer 2: Sticky Frosted Bottom Dock */}
        <div
          ref={dockRef}
          className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 overscroll-none border-t border-border bg-background/80 px-2.5 pt-2 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] backdrop-blur-lg md:gap-2.5 md:px-4 md:pt-2.5 dark:bg-black/75"
        >
          <MapStatusBar position={game.position} />

          {/* Mobile Quick Pills (matching v1) */}
          <div className="flex w-full max-w-2xl items-center gap-1.5 overflow-x-auto pb-0.5 md:hidden">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSidebarOpen(true)}
              className="shrink-0 gap-1.5"
            >
              <Wallet className="size-3.5" />
              <CashTicker units={game.totalAssets} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={openRanking}
              className="shrink-0 gap-1.5"
            >
              <Trophy className="size-3.5" />
              {t("sidebar.ranking")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={openNotifications}
              className="shrink-0 gap-1.5"
            >
              <Bell className="size-3.5" />
              {t("sidebar.notifications")}
              {game.unreadCount > 0 ? (
                <Badge className="h-4 min-w-4 px-1 text-[10px]">
                  {game.unreadCount}
                </Badge>
              ) : null}
            </Button>
          </div>

          <DiceRollBar
            controller={controller}
            holdRef={holdRef}
            boundsRef={boundsRef}
            projectorRef={projectorRef}
            playPaneRef={playPaneRef}
            restFaces={restFaces}
            rollLocked={game.rollLocked}
            onBeforeStart={cancelShrink}
            onLanded={handleLanded}
          />
        </div>

        {/* Layer 3: Full-Bleed Transparent 3D Dice Overlay on Top of Chat Bubbles */}
        <DiceOverlay
          controller={controller}
          holdRef={holdRef}
          boundsRef={boundsRef}
          projectorRef={projectorRef}
          shrinkTargetRef={shrinkTargetRef}
          restFaces={restFaces}
          restPose={restPose}
          visibleIdle={visibleIdle}
          dockInsetPx={dockInsetPx}
          topInsetPx={topInsetPx}
        />
      </main>

      {/* Mobile Sidebar Sheet */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="w-[88vw] max-w-sm p-0">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle>
              <Wordmark size="sm" />
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-hidden p-4">
            <SidebarContent
              compactHeader
              cash={game.cash}
              stock={game.stock}
              stockValue={game.stockValue}
              totalAssets={game.totalAssets}
              startedAt={game.startedAt}
              unreadCount={game.unreadCount}
              onOpenRanking={openRanking}
              onOpenNotifications={openNotifications}
              onOpenSettings={openSettings}
              onReset={handleReset}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Settings Sheet */}
      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="right" className="w-full max-w-md p-0">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle className="text-lg font-bold">
              ⚙️ {t("settings.title")}
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5">
            <SettingsPanel />
          </div>
        </SheetContent>
      </Sheet>

      <RankingSheet
        open={rankingOpen}
        onOpenChange={setRankingOpen}
        entries={game.ranking}
      />

      <NotificationsSheet
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        items={game.notifications}
      />
    </div>
  );
}

export const Route = createFileRoute("/")({ component: MiniDiceGame });
