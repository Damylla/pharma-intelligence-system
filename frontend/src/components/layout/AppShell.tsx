import React, { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calendar,
  ChevronRight,
  Clock,
  Database,
  Grid2x2,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { DatePreset, SIMULATION_START_DATE, useApp } from "@/context/AppContext";
import { formatDateLocalized } from "@/i18n/formatters";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "@/components/ui/primitives";
import { Toaster } from "@/components/ui/overlays";

type GroupKey = keyof typeof translations.en.nav.groups;
type ItemKey = keyof typeof translations.en.nav.items;

interface NavItem {
  to: string;
  key: ItemKey;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  id: GroupKey;
  railIcon: React.ComponentType<{ className?: string }>;
  defaultRoute: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    railIcon: LayoutDashboard,
    defaultRoute: "/",
    items: [{ to: "/", key: "overview", icon: LayoutDashboard }],
  },
  {
    id: "commercial",
    railIcon: BarChart3,
    defaultRoute: "/sales",
    items: [
      { to: "/sales", key: "sales", icon: BarChart3 },
      { to: "/profitability", key: "profitability", icon: Wallet },
      { to: "/forecasting", key: "forecasting", icon: TrendingUp },
    ],
  },
  {
    id: "inventory",
    railIcon: Boxes,
    defaultRoute: "/inventory",
    items: [
      { to: "/inventory", key: "inventory", icon: Boxes },
      { to: "/risk", key: "risk", icon: AlertTriangle },
      { to: "/suppliers", key: "suppliers", icon: Truck },
      { to: "/abc-xyz", key: "abcXyz", icon: Grid2x2 },
    ],
  },
  {
    id: "operations",
    railIcon: Database,
    defaultRoute: "/transactions",
    items: [
      { to: "/transactions", key: "transactions", icon: ArrowLeftRight },
      { to: "/sql-lab", key: "sqlLab", icon: Database },
      { to: "/system-health", key: "systemHealth", icon: Activity },
    ],
  },
];

const PRESET_IDS: Exclude<DatePreset, "custom">[] = ["30d", "90d", "180d", "12m", "24m"];

function BrandEmblem() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-glacier text-white shadow-[0_2px_10px_rgba(104,124,245,0.35)]">
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="5"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M12 7.8V16.2M7.8 12H16.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function getBreadcrumb(
  pathname: string,
  t: (typeof translations)[keyof typeof translations]
): { group: string; page: string } {
  for (const g of NAV_GROUPS) {
    for (const item of g.items) {
      if (item.to === pathname) {
        return { group: t.nav.groups[g.id], page: t.nav.items[item.key] };
      }
    }
  }
  return { group: t.nav.groups.overview, page: t.nav.items.overview };
}

function isGroupActive(group: NavGroup, pathname: string): boolean {
  return group.items.some((item) => item.to === pathname);
}

function ContextualSidebarBody({
  onNavigate,
  onToggleCollapse,
  showCollapseBtn = true,
}: {
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
  showCollapseBtn?: boolean;
}) {
  const { language, t, referenceMode, referenceDate } = useApp();

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Subtle macOS Pro bottom-left atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-brand/10 blur-3xl dark:bg-brand/15"
      />

      {/* Brand Header */}
      <div className="flex h-[54px] items-center justify-between border-b border-hairline px-4">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold tracking-[-0.016em] text-ink">
            {t.brand.name}
          </p>
          <p className="truncate text-[11px] text-ink-tertiary">{t.brand.tagline}</p>
        </div>
        {showCollapseBtn && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={t.nav.collapseSidebar}
            className="rounded-lg p-1.5 text-ink-tertiary hover:bg-surface-subtle hover:text-ink transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Active Workspace Context Pill */}
      <div className="px-3 pt-3.5 pb-1">
        <div className="flex items-center gap-2.5 rounded-xl border border-hairline bg-surface-subtle/80 px-3 py-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-mist text-brand text-[11px] font-semibold">
            PI
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-ink">
              {referenceMode === "simulation" ? t.nav.snapshotMode : t.nav.liveMode}
            </p>
            <p className="truncate text-[10.5px] text-ink-tertiary tabular-nums">
              {formatDateLocalized(referenceDate, language)} · TRY
            </p>
          </div>
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-semantic-positive"
            title={t.brand.statusConnected}
          />
        </div>
      </div>

      {/* Navigation Tree */}
      <nav
        aria-label={language === "tr" ? "Ana gezinme" : "Primary navigation"}
        className="relative z-10 flex-1 space-y-4 overflow-y-auto px-3 py-3.5"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-tertiary">
              {t.nav.groups[group.id]}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/"}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.8px] font-medium transition-all duration-150 ease-apple",
                          isActive
                            ? "bg-gradient-to-r from-brand/20 via-brand/10 to-transparent text-ink border border-brand/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                            : "border border-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink"
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={cn(
                              "h-[15px] w-[15px] shrink-0 transition-colors",
                              isActive
                                ? "text-brand"
                                : "text-ink-tertiary group-hover:text-ink"
                            )}
                          />
                          <span className="truncate">{t.nav.items[item.key]}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Calm System Status Link */}
      <div className="relative z-10 border-t border-hairline px-3.5 py-3">
        <NavLink
          to="/system-health"
          onClick={onNavigate}
          className="flex items-center justify-between rounded-lg px-1 py-0.5 text-[11.5px] text-ink-secondary transition-colors hover:text-ink"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-semantic-positive" />
            {t.brand.statusConnected}
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-ink-tertiary" />
        </NavLink>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    language,
    setLanguage,
    t,
    theme,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    referenceMode,
    setReferenceMode,
    referenceDate,
    datePreset,
    setDatePreset,
    startDate,
    endDate,
    setCustomRange,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();
  const [customOpen, setCustomOpen] = useState(false);

  const crumb = getBreadcrumb(location.pathname, t);
  const hideDateControls =
    location.pathname === "/sql-lab" || location.pathname === "/system-health";

  const leftOffsetClass = sidebarCollapsed ? "lg:pl-[56px]" : "lg:pl-[280px]";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* LAYER 1: Desktop Compact Icon Navigation Rail (56px) */}
      <aside
        aria-label={language === "tr" ? "Çalışma alanı ikon çubuğu" : "Workspace icon rail"}
        className="fixed inset-y-0 left-0 z-40 hidden w-[56px] flex-col items-center justify-between border-r border-hairline bg-rail py-3 lg:flex"
      >
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label={t.brand.name}
            className="transition-transform hover:scale-[1.03]"
          >
            <BrandEmblem />
          </button>

          <div className="my-1 h-px w-6 bg-hairline" />

          <Tooltip.Provider delayDuration={120}>
            <div className="flex flex-col items-center gap-1.5">
              {NAV_GROUPS.map((group) => {
                const Icon = group.railIcon;
                const active = isGroupActive(group, location.pathname);
                return (
                  <Tooltip.Root key={group.id}>
                    <Tooltip.Trigger asChild>
                      <button
                        type="button"
                        onClick={() => navigate(group.defaultRoute)}
                        aria-label={t.nav.groups[group.id]}
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-150",
                          active
                            ? "bg-titanium text-brand border border-brand/30 shadow-sm"
                            : "text-ink-tertiary hover:bg-surface-subtle hover:text-ink"
                        )}
                      >
                        <Icon className="h-[17px] w-[17px]" />
                      </button>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content
                        side="right"
                        sideOffset={10}
                        className="z-50 rounded-lg border border-hairline-strong bg-surface-elevated px-2.5 py-1.5 text-[12px] font-medium text-ink shadow-elevated"
                      >
                        {t.nav.groups[group.id]}
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                );
              })}
            </div>
          </Tooltip.Provider>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label={t.nav.expandSidebar}
              title={t.nav.expandSidebar}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-tertiary hover:bg-surface-subtle hover:text-ink transition-colors"
            >
              <PanelLeftOpen className="h-[17px] w-[17px]" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t.nav.lightMode : t.nav.darkMode}
            title={theme === "dark" ? t.nav.lightMode : t.nav.darkMode}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-tertiary hover:bg-surface-subtle hover:text-ink transition-colors"
          >
            {theme === "dark" ? (
              <Sun className="h-[17px] w-[17px]" />
            ) : (
              <Moon className="h-[17px] w-[17px]" />
            )}
          </button>
        </div>
      </aside>

      {/* LAYER 2: Desktop Expandable Contextual Sidebar (224px) */}
      <aside
        className={cn(
          "fixed inset-y-0 left-[56px] z-30 hidden w-[224px] border-r border-hairline bg-sidebar transition-transform duration-200 ease-apple lg:block",
          sidebarCollapsed ? "-translate-x-full pointer-events-none" : "translate-x-0"
        )}
      >
        <ContextualSidebarBody onToggleCollapse={() => setSidebarCollapsed(true)} />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-[272px] border-r border-hairline bg-sidebar shadow-elevated">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label={t.nav.closeMenu}
              className="absolute right-3 top-3.5 z-20 rounded-lg p-1.5 text-ink-tertiary hover:bg-surface-subtle hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
            <ContextualSidebarBody
              showCollapseBtn={false}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* MAIN CONTENT COLUMN */}
      <div className={cn("flex min-h-screen flex-col", leftOffsetClass)}>
        {/* Top Translucent macOS Pro Header with Breadcrumbs & Controls */}
        <header className="glass-bar sticky top-0 z-20 border-b border-hairline">
          <div className="mx-auto flex min-h-[54px] max-w-[1460px] flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:px-6 lg:px-7">
            {/* Left: Mobile trigger + Breadcrumbs */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t.nav.openMenu}
                className="rounded-xl p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <nav aria-label={language === "tr" ? "Konum yolu" : "Breadcrumb"} className="flex items-center gap-1.5 text-[12.5px] min-w-0">
                <span className="hidden sm:inline text-ink-tertiary">{t.brand.breadcrumbRoot}</span>
                <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-ink-tertiary/60 shrink-0" />
                <span className="hidden md:inline text-ink-tertiary truncate">{crumb.group}</span>
                <ChevronRight className="hidden md:inline h-3.5 w-3.5 text-ink-tertiary/60 shrink-0" />
                <span className="font-medium text-ink truncate">{crumb.page}</span>
              </nav>
            </div>

            {/* Right: Period Selector + Reference Date + Language + Theme */}
            <div className="flex flex-wrap items-center gap-2">
              {!hideDateControls && (
                <div
                  role="group"
                  aria-label={language === "tr" ? "Raporlama dönemi" : "Reporting period"}
                  className="inline-flex items-center rounded-xl border border-hairline bg-surface-subtle/90 p-0.5"
                >
                  {PRESET_IDS.map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        setDatePreset(pid);
                        setCustomOpen(false);
                      }}
                      className={cn(
                        "rounded-lg px-2 py-1 text-[11.5px] font-medium transition-all",
                        datePreset === pid
                          ? "bg-titanium text-ink shadow-sm"
                          : "text-ink-secondary hover:text-ink"
                      )}
                    >
                      {t.nav.presets[pid]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomOpen((o) => !o)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium transition-all",
                      datePreset === "custom" || customOpen
                        ? "bg-titanium text-ink shadow-sm"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Calendar className="h-3 w-3" />
                    <span className="hidden sm:inline">{t.nav.custom}</span>
                  </button>
                </div>
              )}

              {/* Reference Date Selector */}
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface-subtle/90 px-2.5 py-1">
                <Clock className="h-3.5 w-3.5 text-glacier shrink-0" />
                <select
                  aria-label={t.brand.referenceLabel}
                  value={referenceMode}
                  onChange={(e) => setReferenceMode(e.target.value as "simulation" | "live")}
                  className="bg-transparent text-[11.5px] font-medium text-ink focus:outline-none cursor-pointer pr-0.5"
                >
                  <option value="simulation" className="bg-surface text-ink">
                    {t.nav.snapshotOption}
                  </option>
                  <option value="live" className="bg-surface text-ink">
                    {t.nav.liveOption}
                  </option>
                </select>
                <InfoTooltip label={t.brand.referenceLabel} content={t.nav.refTooltip} />
              </div>

              {/* Compact Apple-style EN / TR Language Switcher */}
              <div
                role="group"
                aria-label={language === "tr" ? "Dil seçimi" : "Language"}
                className="inline-flex items-center rounded-xl border border-hairline bg-surface-subtle/90 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  aria-pressed={language === "en"}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold tracking-wide transition-all",
                    language === "en"
                      ? "bg-titanium text-ink shadow-sm"
                      : "text-ink-tertiary hover:text-ink"
                  )}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("tr")}
                  aria-pressed={language === "tr"}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold tracking-wide transition-all",
                    language === "tr"
                      ? "bg-titanium text-ink shadow-sm"
                      : "text-ink-tertiary hover:text-ink"
                  )}
                >
                  TR
                </button>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? t.nav.lightMode : t.nav.darkMode}
                title={theme === "dark" ? t.nav.lightMode : t.nav.darkMode}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface-subtle text-ink-secondary hover:text-ink transition-colors"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {customOpen && !hideDateControls && (
            <div className="border-t border-hairline bg-surface px-4 py-3 sm:px-6 lg:px-7">
              <div className="mx-auto flex max-w-[1460px] flex-wrap items-center gap-3 text-[12.5px]">
                <label className="flex items-center gap-2 text-ink-secondary">
                  <span>{t.nav.from}</span>
                  <input
                    type="date"
                    min={SIMULATION_START_DATE}
                    max={endDate}
                    value={startDate}
                    onChange={(e) => setCustomRange(e.target.value, endDate)}
                    className="rounded-lg border border-hairline-strong bg-surface-subtle px-2.5 py-1 text-ink tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 text-ink-secondary">
                  <span>{t.nav.to}</span>
                  <input
                    type="date"
                    min={startDate}
                    max={referenceDate}
                    value={endDate}
                    onChange={(e) => setCustomRange(startDate, e.target.value)}
                    className="rounded-lg border border-hairline-strong bg-surface-subtle px-2.5 py-1 text-ink tabular-nums"
                  />
                </label>
                <span className="text-ink-tertiary tabular-nums">
                  {t.nav.activeWindow}: {formatDateLocalized(startDate, language)} –{" "}
                  {formatDateLocalized(endDate, language)}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomOpen(false)}
                  className="ml-auto text-brand font-medium hover:underline"
                >
                  {t.nav.done}
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Main Workspace Canvas */}
        <main className="mx-auto w-full max-w-[1460px] flex-1 px-4 py-6 sm:px-6 lg:px-7 lg:py-7">
          {children}
        </main>

        {/* Quiet Minimalist Transparency Footer */}
        <footer className="border-t border-hairline bg-surface/40">
          <div className="mx-auto flex max-w-[1460px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11.5px] text-ink-tertiary sm:px-6 lg:px-7">
            <span className="inline-flex items-center gap-1.5">
              <span>{t.brand.footerNotice}</span>
              <InfoTooltip label={t.brand.footerNotice} content={t.brand.footerTooltip} />
            </span>
            <span className="tabular-nums">
              {formatDateLocalized(startDate, language)} – {formatDateLocalized(endDate, language)}
            </span>
          </div>
        </footer>
      </div>

      <Toaster />
    </div>
  );
}
