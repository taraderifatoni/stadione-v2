"use client";
import { SocialMirrorsPanel } from "./social-mirrors-panel";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import {
  Archive,
  BookmarkPlus,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  LoaderCircle,
  Newspaper,
  Pencil,
  Plus,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Trophy,
  Video,
  X,
  LayoutGrid,
} from "lucide-react";
import { toast } from "sonner";
import { PerformanceCell, InsightsPanel, type ContentInsight } from "./insights-panel";
import { WEEKLY_MATRIX, type EditorialSlot } from "@/lib/cms/editorial";

type Asset = {
  video_url?: string | null;
  type?: string;
  eyebrow?: string;
  headline?: string;
  body?: string;
  tone?: string;
  layout?: "photo" | "full_text";
  image_url?: string | null;
  url?: string | null;
};
type ContentItem = {
  id: string;
  parent_id?: string | null;
  external_post_id?: string | null;
  external_url?: string | null;
  kind: "ARTICLE" | "SOCIAL";
  format: string;
  title: string;
  slug?: string | null;
  excerpt?: string | null;
  body?: string | null;
  caption?: string | null;
  hashtags?: string[];
  platforms?: string[];
  category?: string | null;
  status: string;
  source_url?: string | null;
  source_name?: string | null;
  assets?: Asset[];
  scheduled_at?: string | null;
  published_at?: string | null;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
  editorial_meta?: Record<string, unknown>;
  source_snapshot?: Record<string, unknown>;
  source_rights_status?: string;
};
type Activity = {
  id: string;
  content_id: string;
  action: string;
  from_status?: string | null;
  to_status?: string | null;
  created_at: string;
};
type Candidate = {
  id?: string;
  title: string;
  snippet?: string | null;
  source?: string | null;
  sourceUrl?: string | null;
  imageUrl?: string | null;
  imageUrls?: string[] | null;
  publishedAt?: string | null;
  engine?: string | null;
  metrics?: Record<string, number | string | null>;
};
type TrendSource = { cached: boolean; items: Candidate[] };
type TrendPool = {
  date: string;
  fetchedAt: string;
  sources: Record<string, TrendSource>;
};
type MetaConnection = {
  configured: boolean;
  connected: boolean;
  account: string | null;
};
type PublishAttempt = {
  content_id: string;
  state: string;
  creation_id?: string | null;
  media_id?: string | null;
  error_message?: string | null;
};
type Usage = {
  used: number;
  limit: number;
  automatedLimit: number;
  configured: boolean;
};
type View =
  "pipeline" | "board" | "matrix" | "references" | "calendar" | "history" | "settings";

const STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "border-white/10 bg-white/5 text-[#C9C8CE]" },
  PENDING_REVIEW: {
    label: "Perlu review",
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  SCHEDULED: {
    label: "Terjadwal",
    cls: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  },
  PUBLISHED: {
    label: "Tayang",
    cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  ARCHIVED: {
    label: "Arsip",
    cls: "border-white/10 bg-black/20 text-[#9A99A1]",
  },
  REJECTED: {
    label: "Ditolak",
    cls: "border-red-500/30 bg-red-500/10 text-red-300",
  },
};

const formatDate = (value?: string | null, time = true) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      }).format(new Date(value))
    : "Belum diatur";

const localInput = (value?: string | null) => {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
};
const wibToIso = (value: string) =>
  value ? new Date(`${value}:00+07:00`).toISOString() : null;

function StatusBadge({ value }: { value: string }) {
  const tone = STATUS[value] || STATUS.DRAFT;
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.08em] ${tone.cls}`}
    >
      {tone.label}
    </span>
  );
}

export function ContentWorkspace() {
  const [insights, setInsights] = useState<Record<string, ContentInsight>>({});
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightItem, setInsightItem] = useState<ContentItem | null>(null);
  async function refreshInsights(ids?: string[], force = false) {
    setInsightsLoading(true);
    try {
      const response = await fetch("/api/admin/cms/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(ids?.length ? { ids } : {}), force }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Insight gagal dimuat");
      setInsights(result.insights || {});
    } catch (e) { toast.error(e instanceof Error ? e.message : "Insight gagal dimuat"); }
    finally { setInsightsLoading(false); }
  }
  const [items, setItems] = useState<ContentItem[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [usage, setUsage] = useState<Usage>({
    used: 0,
    limit: 100,
    automatedLimit: 93,
    configured: false,
  });
  const [schedulerEnabled, setSchedulerEnabled] = useState(false);
  const [metaConnection, setMetaConnection] = useState<MetaConnection>({
    configured: false,
    connected: false,
    account: null,
  });
  const [attempts, setAttempts] = useState<PublishAttempt[]>([]);
  const [pool, setPool] = useState<TrendPool | null>(null);
  const [view, setView] = useState<View>("board");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [trendOpen, setTrendOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [selected, setSelected] = useState<ContentItem | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [contentResponse, trendResponse] = await Promise.all([
        fetch("/api/admin/cms", { cache: "no-store" }),
        fetch("/api/admin/cms/trends", { cache: "no-store" }),
      ]);
      const content = await contentResponse.json();
      const trends = await trendResponse.json();
      if (!contentResponse.ok)
        throw new Error(content.error || "CMS gagal dimuat");
      setLoadError("");
      setItems(content.items || []);
      // Insight collection is independent of the content/schedule load.
      setInsightsLoading(true);
      void fetch("/api/admin/cms/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) })
        .then(async response => { const result = await response.json(); if (!response.ok) throw Error(result.error || "Insight gagal dimuat"); setInsights(result.insights || {}); })
        .catch(error => toast.error(error instanceof Error ? error.message : "Insight gagal dimuat"))
        .finally(() => setInsightsLoading(false));
      setSchedulerEnabled(Boolean(content.schedulerEnabled));
      setMetaConnection(
        content.meta || { configured: false, connected: false, account: null },
      );
      setAttempts(content.attempts || []);
      setActivities(content.activities || []);
      setUsage(
        content.usage ||
          trends.usage || {
            used: 0,
            limit: 100,
            automatedLimit: 93,
            configured: false,
          },
      );
      setPool(trends.run?.pool || null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "CMS gagal dimuat";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const counts = useMemo(
    () => ({
      all: items.length,
      review: items.filter((item) => item.status === "PENDING_REVIEW").length,
      scheduled: items.filter((item) => item.status === "SCHEDULED").length,
      published: items.filter((item) => item.status === "PUBLISHED").length,
    }),
    [items],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      const haystack = [
        item.title,
        item.category,
        item.source_name,
        ...(item.platforms || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return (
        (!needle || haystack.includes(needle)) &&
        (kind === "ALL" || item.kind === kind) &&
        (status === "ALL" || item.status === status)
      );
    });
  }, [items, query, kind, status]);

  function scanTrends() {
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/cms/trends", {
          method: "POST",
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Pemindaian tren gagal");
        setPool(result.run.pool);
        setUsage(result.usage);
        setTrendOpen(true);
        toast.success("Kolam tren olahraga hari ini sudah siap");
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Pemindaian tren gagal",
        );
      }
    });
  }

  function createFromTrend(
    candidate: Candidate,
    decision: "FEED" | "REEL" | "BOTH" | "REJECT",
  ) {
    startTransition(async () => {
      try {
        const response = await fetch("/api/admin/cms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create_from_trend",
            candidate,
            decision,
          }),
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Keputusan kandidat gagal disimpan");
        toast.success(
          decision === "REJECT"
            ? "Kandidat dilewati dan dicatat"
            : `Draf manual ${decision === "BOTH" ? "Feed + Reels" : decision} sudah dibuat; buka draf untuk edit dan posting`,
        );
        setTrendOpen(false);
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Keputusan kandidat gagal disimpan",
        );
      }
    });
  }

  const usageReady = Number(usage.limit) > 0 && Number.isFinite(Number(usage.used));
  return (
    <div className="min-h-[60vh] text-[#F8F7F4]">
      {loadError && (
        <div role="alert" className="mx-4 mt-4 rounded-xl border border-[#7A2A36] bg-[#2A1418] px-4 py-3 text-sm text-[#FCA5A5] sm:mx-6 lg:mx-8">
          <strong>Editorial belum bisa dimuat.</strong> {loadError}. Papan di bawah kosong sampai data berhasil dimuat. Jika akun ini bukan platform admin, minta akses ke tim.
        </div>
      )}
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 pt-5 pb-3 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-[-.02em]">Editorial</h1>
          <p className="text-sm text-[#9A99A1]">Artikel, Reel, dan jadwal tayang Stadione</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setManualOpen(true)}
            className="hidden h-10 items-center gap-2 rounded-xl border border-[#3A3A3E] bg-[#1B1B1E] px-4 text-xs font-bold hover:border-[#C9C8CE]/50 sm:inline-flex"
          >
            <Plus size={16} /> Buat manual
          </button>
          <button
            onClick={pool ? () => setTrendOpen(true) : scanTrends}
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#84102D] px-4 text-xs font-bold text-white shadow-[0_12px_28px_rgba(132,16,45,.24)] hover:bg-[#A51A3A] disabled:opacity-50"
          >
            {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}{" "}
            {pool ? "Buka tren" : "Ambil tren hari ini"}
          </button>
        </div>
      </header>

      <main className="px-4 py-5 sm:px-6 lg:px-8">
        {view !== "board" && (
          <>
          <SocialMirrorsPanel />
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi
              label="Semua konten"
              value={counts.all}
              icon={LayoutDashboard}
              onClick={() => {
                setStatus("ALL");
                setView("pipeline");
              }}
            />
            <Kpi
              label="Perlu review"
              value={counts.review}
              icon={Pencil}
              accent="#F59E0B"
              onClick={() => {
                setStatus("PENDING_REVIEW");
                setView("pipeline");
              }}
            />
            <Kpi
              label="Terjadwal"
              value={counts.scheduled}
              icon={Clock3}
              accent="#60A5FA"
              onClick={() => {
                setStatus("SCHEDULED");
                setView("pipeline");
              }}
            />
            <Kpi
              label="Sudah tayang"
              value={counts.published}
              icon={CheckCircle2}
              accent="#34D399"
              onClick={() => {
                setStatus("PUBLISHED");
                setView("pipeline");
              }}
            />
            <div className="rounded-2xl border border-[#3A3A3E] bg-[#1B1B1E] p-4">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#C9C8CE]">
                <span>SerpApi bulan ini</span>
                {usageReady ? (
                  <span>
                    {usage.used}/{usage.limit}
                  </span>
                ) : (
                  <span className="text-[#9A99A1]">belum ada data</span>
                )}
              </div>
              {usageReady && (
                <>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#26262A]">
                    <div className="h-full rounded-full bg-[#84102D]" style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} />
                  </div>
                  <div className="mt-2 text-[10px] text-[#9A99A1]">
                    Batas otomatis {usage.automatedLimit}. Cadangan {usage.limit - usage.automatedLimit} request.
                  </div>
                </>
              )}
            </div>
          </section>
          </>
        )}

        <div className="mt-5 flex flex-col gap-5">
          <nav aria-label="Bagian CMS" className="flex flex-wrap gap-2 rounded-2xl border border-[#3A3A3E] bg-[#1B1B1E] p-2">
            <NavButton
              active={view === "pipeline"}
              icon={Newspaper}
              label="Pipeline konten"
              onClick={() => setView("pipeline")}
            />
            <NavButton
              active={view === "board"}
              icon={LayoutGrid}
              label="Papan kanban"
              onClick={() => setView("board")}
            />
            <NavButton
              active={view === "matrix"}
              icon={Clock3}
              label="Matriks mingguan"
              onClick={() => setView("matrix")}
            />
            <NavButton
              active={view === "references"}
              icon={BookmarkPlus}
              label="Referensi visual bulanan"
              onClick={() => setView("references")}
            />
            <NavButton
              active={view === "calendar"}
              icon={CalendarDays}
              label="Kalender"
              onClick={() => setView("calendar")}
            />
            <NavButton
              active={view === "history"}
              icon={History}
              label="Riwayat aktivitas"
              onClick={() => setView("history")}
            />
            <NavButton
              active={view === "settings"}
              icon={Settings2}
              label="Engine & koneksi"
              onClick={() => setView("settings")}
            />
</nav>

          <section className="min-w-0 rounded-2xl border border-[#3A3A3E] bg-[#1B1B1E]">
            {view === "pipeline" && (
              <Pipeline
                items={filtered}
                loading={loading}
                query={query}
                setQuery={setQuery}
                kind={kind}
                setKind={setKind}
                status={status}
                setStatus={setStatus}
                onEdit={item => setSelected({ ...item, external_url: item.external_url || insights[item.id]?.permalink })}
                onChanged={load}
                insights={insights}
                onInsight={setInsightItem}
              />
            )}
            {view === "board" && (
              <ContentBoard
                items={filtered}
                loading={loading}
                onOpen={item => setSelected({ ...item, external_url: item.external_url || insights[item.id]?.permalink })}
                onShowList={() => setView("pipeline")}
              />
            )}
            {view === "matrix" && (
              <MatrixView
                pending={pending}
                onCreate={async (slot) => {
                  const response = await fetch("/api/admin/cms", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "create_manual",
                      kind: "SOCIAL",
                      slot,
                    }),
                  });
                  const result = await response.json();
                  if (!response.ok)
                    return toast.error(
                      result.error || "Draft slot gagal dibuat",
                    );
                  toast.success(
                    "Draft slot dibuat; isi dengan fakta terverifikasi dan visual berizin",
                  );
                  await load();
                  setSelected(result.item);
                }}
              />
            )}
            {view === "references" && <MonthlyReferences />}
            {view === "calendar" && (
              <CalendarView items={items} onEdit={item => setSelected({ ...item, external_url: item.external_url || insights[item.id]?.permalink })} />
            )}
            {view === "history" && (
              <HistoryView activities={activities} items={items} />
            )}
            {view === "settings" && (
              <SettingsView
                schedulerEnabled={schedulerEnabled}
                meta={metaConnection}
                usage={usage}
                pool={pool}
                onScan={scanTrends}
                pending={pending}
              />
            )}
          </section>
        </div>
      </main>

      {trendOpen && (
        <TrendModal
          pool={pool}
          pending={pending}
          onClose={() => setTrendOpen(false)}
          onRefresh={scanTrends}
          onCreate={createFromTrend}
        />
      )}
      {manualOpen && (
        <ManualModal
          pending={pending}
          onClose={() => setManualOpen(false)}
          onCreated={async () => {
            setManualOpen(false);
            await load();
          }}
        />
      )}
      {insightItem && <SimpleModal wide title={insightItem.title} onClose={() => setInsightItem(null)}>
        <InsightsPanel insight={insights[insightItem.id]} loading={insightsLoading} onRefresh={() => void refreshInsights([insightItem.id], true)} />
      </SimpleModal>}
      {selected && (
        <EditorModal
          item={selected}
          schedulerEnabled={schedulerEnabled}
          attempt={attempts.find((entry) => entry.content_id === selected.id)}
          pending={pending}
          onClose={() => setSelected(null)}
          onSaved={async () => {
            setSelected(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  accent = "#C9C8CE",
  onClick,
}: {
  label: string;
  value: number;
  icon: typeof FileText;
  accent?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-2xl border border-[#3A3A3E] bg-[#1B1B1E] p-4 text-left transition hover:-translate-y-0.5 hover:border-[#84102D]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-[#9A99A1]">{label}</span>
        <Icon size={16} style={{ color: accent }} />
      </div>
      <div className="mt-3 text-2xl font-bold">{value}</div>
    </button>
  );
}

function NavButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof FileText;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${active ? "bg-[#84102D] text-white" : "text-[#C9C8CE] hover:bg-[#26262A] hover:text-[#F8F7F4]"}`}
    >
      <Icon size={17} /> {label}
    </button>
  );
}

// Papan kanban: empat kolom berurutan, Draf → Review → Terjadwal → Publish.
// Kartu hanya dibuka, tidak diseret, supaya status tidak berubah tanpa konfirmasi.
// Kolom Publish memuat artikel dan sosial; tiap kartu menampilkan status tayang masing-masing kanal.
const BOARD_COLUMNS: Array<{ key: string; label: string; hint: string }> = [
  { key: "DRAFT", label: "Draf", hint: "Sedang ditulis" },
  { key: "PENDING_REVIEW", label: "Review", hint: "Menunggu keputusan editor" },
  { key: "SCHEDULED", label: "Terjadwal", hint: "Akan tayang otomatis" },
  { key: "PUBLISHED", label: "Publish", hint: "Artikel & sosial, 14 hari terakhir" },
];
const BOARD_RECENT_DAYS = 14;

function ContentBoard({
  items,
  loading,
  onOpen,
  onShowList,
}: {
  items: ContentItem[];
  loading: boolean;
  onOpen: (item: ContentItem) => void;
  onShowList: () => void;
}) {
  const [mountedAt] = useState(() => Date.now());
  const cutoff = mountedAt - BOARD_RECENT_DAYS * 24 * 60 * 60 * 1000;
  const dateOf = (item: ContentItem) =>
    new Date(item.published_at || item.scheduled_at || item.updated_at || item.created_at).getTime();
  const byId = new Map(items.map((item) => [item.id, item]));

  // Pasangan artikel dan sosial: sosial menunjuk artikel lewat parent_id.
  const pairOf = (item: ContentItem) => {
    if (item.kind === "ARTICLE") {
      const social = items.find((other) => other.kind === "SOCIAL" && other.parent_id === item.id);
      return { article: item, social };
    }
    const article = item.parent_id ? byId.get(item.parent_id) : undefined;
    return { article, social: item };
  };

  const columns = BOARD_COLUMNS.map((col) => {
    let list = items.filter((item) => item.status === col.key);
    if (col.key === "PUBLISHED") list = list.filter((item) => dateOf(item) >= cutoff);
    list = [...list].sort((a, b) => dateOf(col.key === "SCHEDULED" ? a : b) - dateOf(col.key === "SCHEDULED" ? b : a));
    const total = items.filter((item) => item.status === col.key).length;
    return { ...col, list, total };
  });
  const hidden = items.filter((item) => item.status === "ARCHIVED" || item.status === "REJECTED").length;

  if (loading) {
    return <div className="p-6 text-sm text-[#9A99A1]">Memuat papan konten…</div>;
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div />
        <button type="button" onClick={onShowList} className="text-xs font-bold text-[#FF304F] hover:underline">
          Lihat sebagai daftar
        </button>
      </div>
      <div className="grid min-w-[880px] grid-cols-4 items-stretch gap-3">
        {columns.map((col) => (
          <section key={col.key} aria-label={col.label} className="flex h-[calc(100vh-260px)] min-h-[360px] min-w-0 flex-col rounded-xl border border-[#3A3A3E] bg-[#101010]">
            <header className="flex items-center justify-between border-b border-[#3A3A3E] px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F8F7F4]">{col.label}</div>
                <div className="truncate text-[11px] text-[#9A99A1]">{col.hint}</div>
              </div>
              <span className="text-xs font-bold text-[#C9C8CE]">{col.total}</span>
            </header>
            <ul className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
              {col.list.length === 0 && <li className="px-2 py-6 text-center text-xs text-[#9A99A1]">Kosong</li>}
              {col.list.slice(0, 40).map((item) => {
                const { article, social } = pairOf(item);
                const hasVideo = Boolean(social && (social.format === "REEL" || (social.assets || []).some((a) => Boolean(a.video_url))));
                const socialLive = Boolean(social && (social.status === "PUBLISHED" || social.external_url));
                const socialScheduled = Boolean(social && social.status === "SCHEDULED" && social.scheduled_at);
                const reelState = !social
                  ? "belum dibuat"
                  : socialLive
                    ? "tayang"
                    : socialScheduled
                      ? `terjadwal ${formatDate(social.scheduled_at as string, false)}`
                      : hasVideo
                        ? "siap"
                        : "belum";
                const reelOk = Boolean(social) && (socialLive || socialScheduled || hasVideo);
                const chip = (label: string, state: string, ok: boolean) => (
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-white/10 bg-white/5 text-[#9A99A1]"}`}>
                    {label}: {state}
                  </span>
                );
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      className="flex w-full flex-col gap-1 rounded-lg border border-[#3A3A3E] bg-[#1B1B1E] px-3 py-2 text-left hover:border-[#FF304F]/60"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.08em] text-[#9A99A1]">
                        <span>{item.kind === "ARTICLE" ? "Artikel" : "Sosial"}</span>
                        {item.category && <span>· {item.category}</span>}
                      </div>
                      <div className="line-clamp-2 text-sm font-semibold leading-snug text-[#F8F7F4]">{item.title}</div>
                      <div className="flex flex-wrap gap-1">
                        {col.key === "PUBLISHED" && article && chip("Artikel", article.status === "PUBLISHED" ? "tayang" : "belum", article.status === "PUBLISHED")}
                        {chip(col.key === "PUBLISHED" ? "Reel/IG" : "Reel", reelState, reelOk)}
                      </div>
                      <div className="text-[11px] text-[#9A99A1]">
                        {col.key === "SCHEDULED" && item.scheduled_at
                          ? `Tayang ${formatDate(item.scheduled_at)}`
                          : col.key === "PUBLISHED" && item.published_at
                            ? `Tayang ${formatDate(item.published_at, false)}`
                            : `Diubah ${formatDate(item.updated_at, false)}`}
                      </div>
                    </button>
                  </li>
                );
              })}
              {col.total > col.list.length && (
                <li>
                  <button type="button" onClick={onShowList} className="px-2 py-2 text-left text-xs font-bold text-[#FF304F] hover:underline">
                    {col.total - col.list.length} lainnya di daftar
                  </button>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
      {hidden > 0 && (
        <div className="mt-3 text-xs text-[#9A99A1]">
          {hidden} konten diarsipkan atau ditolak. Lihat di daftar pipeline.
        </div>
      )}
    </div>
  );
}

function Pipeline({
  items,
  loading,
  query,
  setQuery,
  kind,
  setKind,
  status,
  setStatus,
  onEdit,
  onChanged,
  insights,
  onInsight,
}: {
  items: ContentItem[];
  loading: boolean;
  query: string;
  setQuery: (v: string) => void;
  kind: string;
  setKind: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  onEdit: (item: ContentItem) => void;
  onChanged: () => Promise<void>;
  insights: Record<string, ContentInsight>;
  onInsight: (item: ContentItem) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("archive");
  const [working, setWorking] = useState(false);
  const selectable = items.filter(
    (item) => !["SCHEDULED", "PUBLISHING"].includes(item.status),
  );
  async function applyBulk() {
    if (!selectedIds.length) return;
    if (
      bulkAction === "delete" &&
      !window.confirm(
        `Hapus ${selectedIds.length} konten terpilih? Posting Instagram dan salinan Facebook terkait ikut dihapus. Artikel pasangan tetap disimpan. Tindakan ini tidak dapat dibatalkan.`,
      )
    )
      return;
    if (bulkAction === "archive" && !window.confirm("Arsipkan konten terpilih di CMS? Postingan Instagram dan Facebook tetap tayang; arsip Instagram dilakukan lewat aplikasinya.")) return;
    setWorking(true);
    try {
      if (bulkAction === "delete") {
        const response = await fetch("/api/admin/cms", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: selectedIds, sync_meta: true }),
        });
        const result = await response.json();
        if (!response.ok || result.results?.some((row: { ok: boolean }) => !row.ok)) {
          await onChanged();
          const failures = (result.results || []).filter((row: { ok: boolean }) => !row.ok);
          throw new Error(`${result.deleted || 0} berhasil dihapus. ${failures.map((row: { error: string }) => row.error).join(" ") || result.error || "Hapus massal gagal"}`);
        }
        toast.success(`${result.deleted} konten dihapus permanen`);
      } else {
        for (const id of selectedIds) {
          const response = await fetch("/api/admin/cms", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, action: "archive" }),
          });
          const result = await response.json();
          if (!response.ok)
            throw new Error(result.error || "Arsip massal gagal");
        }
        toast.success(`${selectedIds.length} konten diarsipkan`);
      }
      setSelectedIds([]);
      await onChanged();
    } catch (error) {
      await onChanged();
      setSelectedIds([]);
      toast.error(error instanceof Error ? error.message : "Bulk action gagal");
    } finally {
      setWorking(false);
    }
  }
  return (
    <>
      <div className="border-b border-[#3A3A3E] p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9A99A1]"
              size={16}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul, kategori, sumber..."
              className="h-11 w-full rounded-xl border border-[#3A3A3E] bg-[#101010] pl-10 pr-3 text-xs outline-none focus:border-[#84102D]"
            />
          </div>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="h-11 rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs font-bold"
          >
            <option value="ALL">Semua jenis</option>
            <option value="ARTICLE">Artikel</option>
            <option value="SOCIAL">Social media</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs font-bold"
          >
            <option value="ALL">Semua status</option>
            {Object.entries(STATUS).map(([value, x]) => (
              <option key={value} value={value}>
                {x.label}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[#C9C8CE]">
            <input
              type="checkbox"
              checked={
                selectable.length > 0 &&
                selectable.every((item) => selectedIds.includes(item.id))
              }
              onChange={(e) =>
                setSelectedIds(
                  e.target.checked ? selectable.map((item) => item.id) : [],
                )
              }
              className="accent-[#84102D]"
            />
            Pilih semua
          </label>
          <span className="text-[10px] text-[#9A99A1]">
            {selectedIds.length} dipilih
          </span>
          <span className="text-[10px] text-[#8A8375]">Performa Instagram tersedia pada setiap posting yang tayang.</span>
          <select
            value={bulkAction}
            onChange={(e) => setBulkAction(e.target.value)}
            className="ml-auto h-9 rounded-lg border border-[#3A3A3E] bg-[#101010] px-3 text-[11px] font-bold"
          >
            <option value="archive">Arsip CMS</option>
            <option value="delete">Hapus Instagram/Facebook + CMS</option>
          </select>
          <button
            onClick={applyBulk}
            disabled={!selectedIds.length || working}
            className="h-9 rounded-lg bg-[#84102D] px-3 text-[11px] font-bold text-white disabled:opacity-35"
          >
            {working ? "Memproses..." : "Terapkan"}
          </button>
        </div>
      </div>
      <div className="divide-y divide-[#3A3A3E]">
        {loading ? (
          <Empty icon={LoaderCircle} text="Memuat workspace..." spin />
        ) : items.length ? (
          items.map((item) => (
            <ContentRow
              key={item.id}
              item={item}
              selected={selectedIds.includes(item.id)}
              onSelect={(checked) =>
                setSelectedIds((current) =>
                  checked
                    ? [...new Set([...current, item.id])]
                    : current.filter((id) => id !== item.id),
                )
              }
              onEdit={() => onEdit(item)}
              insight={insights[item.id]}
              onInsight={() => onInsight(item)}
            />
          ))
        ) : (
          <Empty icon={Search} text="Tidak ada konten yang cocok." />
        )}
      </div>
    </>
  );
}

function ContentRow({
  item,
  selected,
  onSelect,
  onEdit,
  insight,
  onInsight,
}: {
  item: ContentItem;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onEdit: () => void;
  insight?: ContentInsight;
  onInsight: () => void;
}) {
  const cover = item.assets?.find((asset) => asset.image_url || asset.url);
  const canSelect = !["SCHEDULED", "PUBLISHING"].includes(
    item.status,
  );
  return (
    <div className="grid w-full grid-cols-[24px_56px_minmax(0,1fr)] gap-3 p-4 text-left transition hover:bg-[#26262A]/60 sm:grid-cols-[24px_70px_minmax(0,1fr)_135px_100px_170px] sm:items-center sm:p-5">
      <input
        type="checkbox"
        checked={selected}
        disabled={!canSelect}
        onChange={(e) => onSelect(e.target.checked)}
        aria-label={`Pilih ${item.title}`}
        className="accent-[#84102D] disabled:opacity-25"
      />
      <button onClick={onEdit} className="contents">
        <div className="grid h-14 w-14 place-items-center overflow-hidden rounded-xl border border-[#3A3A3E] bg-[#101010] sm:h-[70px] sm:w-[70px]">
          {cover ? (
            <img
              src={cover.image_url || cover.url || ""}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : item.kind === "ARTICLE" ? (
            <FileText size={22} className="text-[#C9C8CE]" />
          ) : (
            <Video size={22} className="text-[#C9C8CE]" />
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#C9C8CE]">
              {item.kind === "ARTICLE"
                ? "Artikel"
                : `${item.platforms?.join(", ")} · ${item.format}`}
            </span>
            <span className="sm:hidden">
              <StatusBadge value={item.status} />
            </span>
          </div>
          <h3 className="line-clamp-2 text-sm font-bold leading-5 text-[#F8F7F4]">
            {item.title}
          </h3>
          <div className="mt-1 truncate text-[10px] text-[#9A99A1]">
            {item.source_name || "Manual"} ·{" "}
            {item.category || "Belum dikategorikan"}
          </div>
        </div>
        <div className="hidden sm:block">
          <div className="text-[10px] text-[#9A99A1]">
            {item.status === "SCHEDULED" ? "Jadwal tayang" : "Terakhir diubah"}
          </div>
          <div className="mt-1 text-xs font-semibold text-[#C9C8CE]">
            {formatDate(
              item.status === "SCHEDULED" ? item.scheduled_at : item.updated_at,
            )}
          </div>
        </div>
        <div className="hidden justify-self-end sm:block">
          <StatusBadge value={item.status} />
        </div>
      </button>
      <div className="col-start-3 sm:col-start-auto"><p className="mb-1 text-[10px] font-bold text-[#8A8375]">Performa Instagram</p><PerformanceCell insight={insight} published={item.kind === "SOCIAL" && Boolean(item.external_post_id || item.published_at)} onOpen={onInsight} /></div>
    </div>
  );
}

function CalendarView({
  items,
  onEdit,
}: {
  items: ContentItem[];
  onEdit: (item: ContentItem) => void;
}) {
  const [cursor, setCursor] = useState(new Date());
  const year = cursor.getFullYear(),
    month = cursor.getMonth();
  const first = new Date(year, month, 1),
    start = new Date(year, month, 1 - first.getDay());
  const days = Array.from(
    { length: 42 },
    (_, i) =>
      new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
  const key = (date: Date | string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(date));
  const byDay = new Map<string, ContentItem[]>();
  items
    .filter((x) => x.scheduled_at || x.published_at)
    .forEach((item) => {
      const k = key(item.scheduled_at || item.published_at!);
      byDay.set(k, [...(byDay.get(k) || []), item]);
    });
  return (
    <div className="p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Kalender editorial</h2>
          <p className="mt-1 text-xs text-[#9A99A1]">
            Artikel dan konten sosial dalam satu jadwal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="grid h-9 w-9 place-items-center rounded-xl border border-[#3A3A3E]"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="min-w-28 text-center text-xs font-bold">
            {new Intl.DateTimeFormat("id-ID", {
              month: "long",
              year: "numeric",
            }).format(cursor)}
          </div>
          <button
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="grid h-9 w-9 place-items-center rounded-xl border border-[#3A3A3E]"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border border-[#3A3A3E]">
        {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((d) => (
          <div
            key={d}
            className="border-b border-[#3A3A3E] bg-[#26262A] p-2 text-center text-[10px] font-bold text-[#C9C8CE]"
          >
            {d}
          </div>
        ))}
        {days.map((day) => (
          <div
            key={day.toISOString()}
            className={`min-h-24 border-b border-r border-[#3A3A3E] p-1.5 ${day.getMonth() === month ? "bg-[#101010]" : "bg-black/30 text-[#9A99A1]"}`}
          >
            <div className="mb-1 text-[10px] font-bold">{day.getDate()}</div>
            {(byDay.get(key(day)) || []).slice(0, 3).map((item) => (
              <button
                key={item.id}
                onClick={() => onEdit(item)}
                className={`mb-1 block w-full truncate rounded px-1.5 py-1 text-left text-[9px] font-bold ${item.kind === "ARTICLE" ? "bg-[#84102D] text-white" : "bg-[#C9C8CE] text-[#101010]"}`}
              >
                {item.title}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function MatrixView({
  pending,
  onCreate,
}: {
  pending: boolean;
  onCreate: (slot: EditorialSlot) => void;
}) {
  const columns = ["Senin", "Selasa–Kamis", "Jumat", "Sabtu–Minggu"];
  const times = [
    { value: "08:00", label: "Pagi", window: "07:00–09:00" },
    { value: "13:00", label: "Siang", window: "12:00–14:00" },
    { value: "20:00", label: "Malam", window: "19:00–21:00" },
  ];
  return (
    <div className="p-4 sm:p-6">
      <div className="mb-5">
        <div className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C9C8CE]">
          Ritme publikasi · WIB
        </div>
        <h2 className="mt-1 text-xl font-bold">Matriks jadwal mingguan</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-[#9A99A1]">
          Slot adalah panduan editorial yang bisa dijadikan draft. Jadwal
          pertandingan aktual mengubah tema; hasil, starting XI, dan live update
          perlu verifikasi sumber terkini.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[130px_repeat(4,minmax(0,1fr))]">
        <div className="hidden lg:block" />
        {columns.map((column) => (
          <div
            key={column}
            className="hidden rounded-xl bg-[#26262A] px-3 py-3 text-[11px] font-bold text-[#C9C8CE] lg:block"
          >
            {column}
          </div>
        ))}
        {times.map((time) => (
          <Fragment key={time.value}>
            <div className="flex items-center gap-3 rounded-xl border border-[#3A3A3E] bg-[#101010] p-3 lg:block">
              <div className="text-sm font-bold">{time.label}</div>
              <div className="text-[10px] text-[#9A99A1]">{time.window}</div>
            </div>
            {columns.map((column) => {
              const group =
                column === "Senin"
                  ? "Senin"
                  : column === "Selasa–Kamis"
                    ? "Selasa–Kamis"
                    : column;
              const slot = WEEKLY_MATRIX.find(
                (entry) => entry.day === group && entry.time === time.value,
              )!;
              return (
                <button
                  key={`${time.value}-${column}`}
                  onClick={() => onCreate(slot)}
                  disabled={pending}
                  className="rounded-xl border border-[#3A3A3E] bg-[#101010] p-3 text-left transition hover:border-[#84102D] disabled:opacity-50"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[9px] font-bold uppercase tracking-[.1em] text-[#A51A3A]">
                      {column} · {slot.time} WIB
                    </span>
                    <Plus size={14} className="shrink-0 text-[#C9C8CE]" />
                  </div>
                  <div className="text-xs font-bold leading-5">
                    {slot.label}
                  </div>
                  <p className="mt-1 text-[10px] leading-4 text-[#8A8375]">
                    {slot.theme}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="inline-flex rounded-full border border-[#3A3A3E] px-2 py-1 text-[9px] text-[#C9C8CE]">
                      {slot.pillar}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#84102D]/40 bg-[#84102D]/10 px-2 py-1 text-[9px] text-[#D58A9D]">
                      {slot.format === "REEL" ? (
                        <Video size={10} />
                      ) : (
                        <FileText size={10} />
                      )}
                      {slot.format}
                    </span>
                  </div>
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className="mt-5 rounded-xl border border-[#3A3A3E] bg-[#101010] p-4 text-[10px] leading-5 text-[#8A8375]">
        <strong className="text-[#C9C8CE]">Panduan visual cover:</strong> satu
        foto asli berizin sebagai fokus, judul 3–7 kata, crop dengan
        wajah/subjek tetap utuh, grading kontras dan grain tipis, aksen
        burgundy/charcoal/cream. Thumbnail SerpApi, Pinterest, dan video TikTok
        hanya referensi; jangan dipakai ulang tanpa izin. Untuk Tarkam/UGC catat
        izin repost, kredit, asal, tanggal, dan moderasi sebelum tayang.
      </div>
    </div>
  );
}

type VisualReference = {
  id: string;
  reference_month: string;
  url: string;
  note: string;
  purpose?: string;
  source_platform?: string;
  created_at: string;
};
const referencePurposes: Record<string, string> = {
  MATCH_RESULT: "Hasil pertandingan",
  MEME: "Meme",
  NEWS_COVER: "Cover berita",
  STATISTICS: "Statistik",
  REELS: "Reels / video",
};
function MonthlyReferences() {
  const [month, setMonth] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
    }).format(new Date()),
  );
  const [items, setItems] = useState<VisualReference[]>([]);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [purpose, setPurpose] = useState("MATCH_RESULT");
  const [file, setFile] = useState<File | null>(null);
  const [loadedMonth, setLoadedMonth] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`/api/admin/cms/references?month=${encodeURIComponent(month)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Referensi gagal dimuat");
        if (active) setItems(result.items || []);
      })
      .catch((error) => {
        if (active)
          toast.error(
            error instanceof Error ? error.message : "Referensi gagal dimuat",
          );
      })
      .finally(() => {
        if (active) setLoadedMonth(month);
      });
    return () => {
      active = false;
    };
  }, [month]);
  async function addReference(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const form = new FormData();
      form.set("month", month);
      form.set("purpose", purpose);
      form.set("url", url);
      form.set("note", note);
      if (file) form.set("file", file);
      const response = await fetch("/api/admin/cms/references", {
        method: "POST",
        body: form,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Referensi gagal disimpan");
      setItems((current) => [result.item, ...current]);
      setUrl("");
      setNote("");
      setFile(null);
      toast.success("Referensi visual bulan ini tersimpan");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Referensi gagal disimpan",
      );
    } finally {
      setSaving(false);
    }
  }
  async function removeReference(id: string) {
    const response = await fetch(
      `/api/admin/cms/references?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    const result = await response.json();
    if (!response.ok)
      return toast.error(result.error || "Referensi gagal dihapus");
    setItems((current) => current.filter((item) => item.id !== id));
    toast.success("Referensi dihapus");
  }
  return (
    <div className="p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C9C8CE]">
            Pustaka acuan desain
          </div>
          <h2 className="mt-1 text-xl font-bold">Referensi visual bulanan</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-[#9A99A1]">
            Simpan maksimal lima acuan untuk kebutuhan berbeda. Gunakan link
            HTTPS dari situs mana pun atau upload gambar; acuan tidak otomatis
            menjadi izin publikasi.
          </p>
        </div>
        <label className="text-[10px] font-bold text-[#C9C8CE]">
          Bulan
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="mt-1 block h-10 rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs text-[#F8F7F4]"
          />
        </label>
      </div>
      <div className="mb-5 rounded-2xl border border-[#3A3A3E] bg-[#101010] p-4 sm:p-5">
        <div className="text-xs font-bold">Tambah acuan {month}</div>
        <form onSubmit={addReference} className="mt-3 grid gap-3">
          <Field label="Kegunaan">
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="input"
            >
              {Object.entries(referencePurposes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Link acuan (opsional jika upload)">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="input"
              placeholder="https://situs-referensi.com/desain"
            />
          </Field>
          <Field label="Atau upload gambar">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-[10px] text-[#C9C8CE] file:mr-2 file:rounded-lg file:border-0 file:bg-[#84102D] file:px-3 file:py-2 file:text-white"
            />
          </Field>
          <Field label="Catatan yang perlu diikuti">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="textarea min-h-20"
              placeholder="Contoh: susunan skor, tipografi, warna, framing, atau ritme edit yang dijadikan acuan."
            />
          </Field>
          <button
            disabled={saving || items.length >= 5 || (!url.trim() && !file)}
            className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-[#84102D] px-4 text-xs font-bold text-white disabled:opacity-50"
          >
            <BookmarkPlus size={15} />
            {saving ? "Menyimpan..." : `Tambah referensi (${items.length}/5)`}
          </button>
        </form>
      </div>
      <div className="mb-3 text-xs font-bold text-[#C9C8CE]">
        {items.length}/5 referensi · {month}
      </div>
      {loadedMonth !== month ? (
        <Empty icon={BookmarkPlus} text="Memuat referensi..." spin />
      ) : items.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#3A3A3E] bg-[#101010] p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-full bg-[#84102D]/20 px-2.5 py-1 text-[9px] font-bold text-[#D58A9D]">
                  {referencePurposes[item.purpose || ""] || "Referensi"}
                </span>
                <button
                  onClick={() => void removeReference(item.id)}
                  aria-label="Hapus referensi"
                  className="rounded-lg border border-[#3A3A3E] p-2 text-[#8A8375] hover:text-red-300"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-w-0 items-center gap-2 break-all text-xs font-bold text-[#F8F7F4] hover:text-[#C9C8CE]"
              >
                <ExternalLink size={14} className="shrink-0" />
                {item.source_platform === "UPLOAD"
                  ? "Buka gambar upload"
                  : item.url}
              </a>
              {item.note && (
                <p className="mt-3 whitespace-pre-wrap text-[11px] leading-5 text-[#C9C8CE]">
                  {item.note}
                </p>
              )}
              <div className="mt-3 text-[9px] text-[#9A99A1]">
                Ditambahkan {formatDate(item.created_at)}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#3A3732] px-5 py-12 text-center text-xs text-[#9A99A1]">
          Belum ada acuan desain untuk bulan ini.
        </div>
      )}
    </div>
  );
}

function HistoryView({
  activities,
  items,
}: {
  activities: Activity[];
  items: ContentItem[];
}) {
  const names = new Map(items.map((item) => [item.id, item.title]));
  return (
    <div>
      <div className="border-b border-[#3A3A3E] p-5">
        <h2 className="text-lg font-bold">Riwayat aktivitas</h2>
        <p className="mt-1 text-xs text-[#9A99A1]">
          Jejak perubahan status untuk kebutuhan kontrol redaksi.
        </p>
      </div>
      <div className="divide-y divide-[#3A3A3E]">
        {activities.length ? (
          activities.map((a) => (
            <div key={a.id} className="flex gap-3 p-4 sm:p-5">
              <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#84102D]/20 text-[#A51A3A]">
                <History size={14} />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold">
                  {names.get(a.content_id) || "Konten"}
                </div>
                <div className="mt-1 text-[10px] text-[#9A99A1]">
                  {a.action.replaceAll("_", " ")} · {a.from_status || "baru"} →{" "}
                  {a.to_status || "tetap"} · {formatDate(a.created_at)}
                </div>
              </div>
            </div>
          ))
        ) : (
          <Empty icon={History} text="Belum ada aktivitas." />
        )}
      </div>
    </div>
  );
}

function SettingsView({
  schedulerEnabled,
  meta,
  usage,
  pool,
  onScan,
  pending,
}: {
  schedulerEnabled: boolean;
  meta: MetaConnection;
  usage: Usage;
  pool: TrendPool | null;
  onScan: () => void;
  pending: boolean;
}) {
  const sources = [
    [
      "Google Trends",
      "Satu snapshot tren olahraga Indonesia per hari",
      "google_trends_trending_now",
    ],
    [
      "Google News",
      "Satu kumpulan berita olahraga terbaru per hari",
      "google_news",
    ],
    [
      "TikTok · video pendek via Bing SERP",
      "Satu pencarian video pendek per minggu; yang ditampilkan hanya hasil TikTok",
      "bing_videos",
    ],
  ];
  return (
    <div className="p-4 sm:p-6">
      <h2 className="text-lg font-bold">Engine & koneksi</h2>
      <p className="mt-1 text-xs text-[#9A99A1]">
        SerpApi menyediakan Google News, Google Trends, dan pencarian video
        pendek. Pencarian video dapat memuat tautan TikTok, bukan feed tren
        TikTok native.
      </p>
      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#3A3A3E] bg-[#101010] p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">SerpApi</div>
              <div className="mt-1 text-[10px] text-[#9A99A1]">
                {usage.configured
                  ? "Kunci API terpasang di server"
                  : "Kunci API belum terpasang"}
              </div>
            </div>
            <span
              className={`h-2.5 w-2.5 rounded-full ${usage.configured ? "bg-emerald-400" : "bg-amber-400"}`}
            />
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#26262A]">
            <div
              className="h-full bg-[#84102D]"
              style={{ width: `${Math.min(100, usage.used)}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-[#9A99A1]">
            <span>{usage.used} terpakai</span>
            <span>{usage.limit - usage.used} tersisa</span>
          </div>
          <p className="mt-3 text-[10px] leading-4 text-[#9A99A1]">
            Rencana hemat: 2 pencarian harian (News + Sports Trends), video
            pendek mingguan; sekitar 67 request/bulan. Hard stop otomatis: 93
            dari 100.
          </p>
        </div>
        <div className="rounded-2xl border border-[#3A3A3E] bg-[#101010] p-4">
          <div className="text-xs font-bold">Meta API</div>
          <div className="mt-1 text-[10px] leading-5 text-[#9A99A1]">
            Publikasi Instagram menggunakan Graph API. Facebook belum tersedia.{" "}
            {schedulerEnabled
              ? "Penjadwalan otomatis aktif."
              : "Penjadwalan otomatis belum aktif."}
          </div>
          <div className="mt-3 inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-300">
            {meta.connected
              ? `Terhubung: @${meta.account || "Instagram"}`
              : meta.configured
                ? "Koneksi perlu diperiksa"
                : "Kredensial belum tersedia"}
          </div>
        </div>
      </div>
      <div className="mt-5 space-y-2">
        {sources.map(([label, description, key]) => (
          <div
            key={key}
            className="flex items-center justify-between rounded-xl border border-[#3A3A3E] bg-[#101010] p-3"
          >
            <div>
              <div className="text-xs font-bold">{label}</div>
              <div className="mt-1 text-[10px] text-[#9A99A1]">
                {description}
              </div>
            </div>
            <span className="text-[10px] font-bold text-[#C9C8CE]">
              {pool?.sources?.[key]
                ? `${pool.sources[key].items.length} item`
                : "Belum diambil"}
            </span>
          </div>
        ))}
      </div>
      <button
        onClick={onScan}
        disabled={pending || !usage.configured}
        className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#84102D] px-4 text-xs font-bold disabled:opacity-40"
      >
        {pending ? (
          <LoaderCircle size={16} className="animate-spin" />
        ) : (
          <Sparkles size={16} />
        )}{" "}
        Sinkronkan kolam tren hari ini
      </button>
    </div>
  );
}

function viralAssessment(candidate: Candidate) {
  const views = Number(candidate.metrics?.views || 0),
    volume = Number(candidate.metrics?.searchVolume || 0),
    increase = Number(candidate.metrics?.increase || 0);
  const score =
    (views >= 100000 ? 3 : views >= 10000 ? 2 : views > 0 ? 1 : 0) +
    (volume >= 50000 ? 2 : volume > 0 ? 1 : 0) +
    (increase >= 100 ? 2 : increase > 0 ? 1 : 0) +
    (candidate.publishedAt ? 1 : 0);
  return score >= 4
    ? {
        label: "TINGGI",
        reason: "Momentum dan sinyal audiens kuat; cocok diproses cepat.",
      }
    : score >= 2
      ? {
          label: "SEDANG",
          reason: "Ada sinyal minat, tetapi angle dan visual perlu diperkuat.",
        }
      : {
          label: "PERLU CEK",
          reason:
            "Sinyal publik terbatas; verifikasi relevansi sebelum diproses.",
        };
}
function TrendModal({
  pool,
  pending,
  onClose,
  onRefresh,
  onCreate,
}: {
  pool: TrendPool | null;
  pending: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onCreate: (
    candidate: Candidate,
    decision: "FEED" | "REEL" | "BOTH" | "REJECT",
  ) => void;
}) {
  const [source, setSource] = useState("google_news");
  const options = [
      { key: "google_news", label: "Google News" },
      { key: "google_trends_trending_now", label: "Google Trends" },
      { key: "bing_videos", label: "Video portal/YouTube/TikTok/X" },
    ],
    items = pool?.sources?.[source]?.items || [];
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[94vh] w-full max-w-5xl overflow-hidden rounded-t-3xl border border-[#3A3A3E] bg-[#1B1B1E] sm:rounded-3xl">
        <div className="flex items-start justify-between border-b border-[#3A3A3E] p-5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C9C8CE]">
              Suggest berita viral
            </div>
            <h2 className="mt-1 text-xl font-bold">
              Kandidat untuk posting manual
            </h2>
            <p className="mt-1 text-[11px] text-[#9A99A1]">
              Buka sumber lalu buat draf Artikel + Carousel, Reels, atau
              keduanya. Nama portal disimpan untuk pemeriksaan internal dan
              tidak dimasukkan ke naskah publik.
            </p>
          </div>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl bg-[#26262A]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto border-b border-[#3A3A3E] p-3">
          {options.map((o) => (
            <button
              key={o.key}
              onClick={() => setSource(o.key)}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold ${source === o.key ? "bg-[#84102D] text-white" : "bg-[#26262A] text-[#C9C8CE]"}`}
            >
              {o.label}{" "}
              <span className="ml-1 opacity-60">
                {pool?.sources?.[o.key]?.items.length || 0}
              </span>
            </button>
          ))}
          <button
            onClick={onRefresh}
            disabled={pending}
            className="ml-auto shrink-0 rounded-xl border border-[#3A3A3E] px-3 py-2 text-xs font-bold text-[#C9C8CE]"
          >
            Refresh cache
          </button>
        </div>
        <div className="max-h-[68vh] overflow-y-auto p-3 sm:p-5">
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((candidate, index) => {
              const viral = viralAssessment(candidate);
              return (
                <div
                  key={candidate.id || `${source}-${index}`}
                  className="overflow-hidden rounded-2xl border border-[#3A3A3E] bg-[#101010]"
                >
                  <div className="flex gap-3 p-3">
                    {candidate.imageUrl ? (
                      <img
                        src={candidate.imageUrl}
                        alt=""
                        className="h-20 w-24 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="grid h-20 w-24 shrink-0 place-items-center rounded-xl bg-[#26262A]">
                        <Trophy size={20} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-2">
                        <span className="text-[9px] font-bold uppercase text-[#C9C8CE]">
                          {candidate.source || source}
                        </span>
                        <span className="rounded bg-[#84102D]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#D58A9D]">
                          POTENSI {viral.label}
                        </span>
                      </div>
                      <h3 className="mt-1 line-clamp-3 text-xs font-bold leading-5">
                        {candidate.title}
                      </h3>
                    </div>
                  </div>
                  {candidate.snippet && (
                    <p className="line-clamp-3 px-3 pb-2 text-[10px] leading-4 text-[#8A8375]">
                      {candidate.snippet}
                    </p>
                  )}
                  <p className="px-3 pb-3 text-[10px] text-[#C9C8CE]">
                    {viral.reason}
                  </p>
                  <div className="flex items-center justify-between border-y border-[#3A3A3E] px-3 py-2">
                    {candidate.sourceUrl ? (
                      <a
                        href={candidate.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-300"
                      >
                        Buka sumber <ExternalLink size={11} />
                      </a>
                    ) : (
                      <span className="text-[9px] text-amber-300">
                        Link sumber belum tersedia
                      </span>
                    )}
                    <span className="text-[9px] text-[#9A99A1]">
                      Mode manual · tidak autopost
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-3">
                    <button
                      disabled={pending}
                      onClick={() => onCreate(candidate, "FEED")}
                      className="rounded-lg bg-[#84102D] px-2 py-2 text-[10px] font-bold"
                    >
                      Artikel + Carousel
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => onCreate(candidate, "REEL")}
                      className="rounded-lg bg-[#84102D] px-2 py-2 text-[10px] font-bold"
                    >
                      Buat Draf Reels
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => onCreate(candidate, "BOTH")}
                      className="rounded-lg border border-[#84102D] px-2 py-2 text-[10px] font-bold text-[#D58A9D]"
                    >
                      Buat Keduanya
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => onCreate(candidate, "REJECT")}
                      className="rounded-lg border border-[#3A3A3E] px-2 py-2 text-[10px] font-bold text-[#8A8375]"
                    >
                      Lewati
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {!items.length && (
            <Empty
              icon={Sparkles}
              text="Belum ada kandidat. Sinkronkan radar terlebih dahulu."
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ManualModal({
  pending,
  onClose,
  onCreated,
}: {
  pending: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("ARTICLE");
  const [format, setFormat] = useState("CAROUSEL");
  async function submit() {
    const response = await fetch("/api/admin/cms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_manual",
        title,
        kind,
        format: kind === "ARTICLE" ? "ARTICLE" : format,
      }),
    });
    const result = await response.json();
    if (!response.ok) return toast.error(result.error || "Gagal membuat draf");
    toast.success("Draf manual dibuat");
    onCreated();
  }
  return (
    <SimpleModal title="Buat draf manual" onClose={onClose}>
      <label className="text-[11px] font-bold text-[#C9C8CE]">
        Jenis konten
      </label>
      <select
        value={kind}
        onChange={(e) => setKind(e.target.value)}
        className="mt-2 h-11 w-full rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs"
      >
        <option value="ARTICLE">Artikel website</option>
        <option value="SOCIAL">Konten Instagram</option>
      </select>
      {kind === "SOCIAL" && (
        <>
          <label className="mt-4 block text-[11px] font-bold text-[#C9C8CE]">
            Format sosial
          </label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs"
          >
            <option value="SINGLE_IMAGE">Gambar tunggal</option>
            <option value="CAROUSEL">Carousel</option>
            <option value="REEL">Reels</option>
          </select>
        </>
      )}
      <label className="mt-4 block text-[11px] font-bold text-[#C9C8CE]">
        Judul kerja
      </label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="mt-2 h-11 w-full rounded-xl border border-[#3A3A3E] bg-[#101010] px-3 text-xs outline-none focus:border-[#84102D]"
        placeholder="Tulis judul konten..."
      />
      <button
        onClick={submit}
        disabled={pending || title.trim().length < 8}
        className="mt-5 h-11 w-full rounded-xl bg-[#84102D] text-xs font-bold text-white disabled:opacity-40"
      >
        Buat draf
      </button>
    </SimpleModal>
  );
}

function EditorModal({
  item,
  schedulerEnabled,
  attempt,
  pending,
  onClose,
  onSaved,
}: {
  item: ContentItem;
  schedulerEnabled: boolean;
  attempt?: PublishAttempt;
  pending: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState({
    title: item.title,
    excerpt: item.excerpt || "",
    body: item.body || "",
    caption: item.caption || "",
    hashtags: (item.hashtags || []).join(" "),
    category: item.category || "",
    scheduled_at: localInput(item.scheduled_at),
  });
  const meta = item.editorial_meta || {};
  const postedInstagram = item.kind === "SOCIAL" && Boolean(item.external_post_id || item.published_at || attempt?.state === "PUBLISHED");
  const editingLocked = item.status === "ARCHIVED" || postedInstagram || ["PUBLISHED", "PREPARING", "PROCESSING", "READY", "PUBLISHING", "UNCERTAIN"].includes(attempt?.state || "");
  const [managementBusy, setManagementBusy] = useState(false);
  const [remoteAction, setRemoteAction] = useState<"archive" | "delete" | null>(null);
  const [remoteConfirmed, setRemoteConfirmed] = useState(false);
  async function manageArchive(action: "archive" | "restore", reported = false) {
    setManagementBusy(true);
    try {
      const response = await fetch("/api/admin/cms", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, action, instagram_archived: reported }) });
      const result = await response.json(); if (!response.ok) throw Error(result.error);
      toast.success(result.message); onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Arsip gagal"); }
    finally { setManagementBusy(false); }
  }
  const [enginePacket, setEnginePacket] = useState(
    JSON.stringify(meta.engine_packet || null, null, 2),
  );
  const [generating, setGenerating] = useState(false);
  const [narrating, setNarrating] = useState(false);
  const [narratorVoice, setNarratorVoice] = useState("publisio-taradfs");
  let illustratedAudio: {motion?:"static"|"photo-pan";scenes?:{title?:string;cutout_url?:string}[];audio_url?:string;music?:{url?:string;credit?:string;rights_evidence?:string;rights_status?:string;volume?:number}} | undefined;
  try {illustratedAudio=JSON.parse(enginePacket)?.media?.illustration_reel} catch { /* Editor may be typing JSON. */ }
  function selectReelMotion(motion: "static" | "photo-pan") {
    try {
      const packet=JSON.parse(enginePacket);
      if (!packet?.media?.illustration_reel) throw Error("Isi packet ilustrasi terlebih dahulu.");
      packet.media.illustration_reel.motion=motion;
      setEnginePacket(JSON.stringify(packet,null,2));
      toast.success("Gerak foto dipilih. Simpan draf sebelum membuat preview.");
    } catch(error) { toast.error(error instanceof Error ? error.message : "Packet belum valid."); }
  }
  function updateSceneCutout(index:number, url:string) {
    try {
      const packet=JSON.parse(enginePacket);
      const scene=packet?.media?.illustration_reel?.scenes?.[index];
      if (!scene) throw Error("Adegan tidak ditemukan.");
      if (url && !/^https:\/\//.test(url)) throw Error("Cutout harus URL HTTPS publik.");
      if (url) scene.cutout_url=url; else delete scene.cutout_url;
      setEnginePacket(JSON.stringify(packet,null,2));
      toast.success("Cutout disimpan dalam packet. Simpan draf sebelum preview.");
    } catch(error) { toast.error(error instanceof Error ? error.message : "Packet belum valid."); }
  }
  function selectFreeMusic() {
    try {
      const packet=JSON.parse(enginePacket);
      if (!packet?.media?.illustration_reel) throw Error("Isi packet ilustrasi terlebih dahulu.");
      const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!base) throw Error("Penyimpanan CMS belum dikonfigurasi.");
      packet.media.illustration_reel.music={url:`${base}/storage/v1/object/public/stadione-cms/music/cc0/holiznacc0-game-travel-1-piano-ce270b4b.mp3`,credit:"Game Travel 1 (Piano) — HoliznaCC0",rights_evidence:"CC0 1.0 Universal: https://freemusicarchive.org/music/holiznacc0/background-music/game-travel-1-piano/",rights_status:"CLEARED",volume:0.12};
      setEnginePacket(JSON.stringify(packet,null,2));
      toast.success("Musik CC0 dipilih. Simpan draf dan buat preview.");
    } catch(error) {toast.error(error instanceof Error ? error.message : "Packet belum valid.")}
  }
  function removeMusic() {
    try { const packet=JSON.parse(enginePacket); if(packet?.media?.illustration_reel) {delete packet.media.illustration_reel.music;setEnginePacket(JSON.stringify(packet,null,2));} }
    catch {toast.error("Packet belum valid.")}
  }
  function updateMusic(field: string, value: string | number) {
    try {
      const packet=JSON.parse(enginePacket);
      if (!packet?.media?.illustration_reel) throw Error("Isi packet ilustrasi terlebih dahulu.");
      packet.media.illustration_reel.music={url:"",credit:"",rights_evidence:"",rights_status:"PENDING",volume:0.12,...packet.media.illustration_reel.music,[field]:value};
      setEnginePacket(JSON.stringify(packet,null,2));
    } catch(error) {toast.error(error instanceof Error ? error.message : "Packet belum valid.")}
  }
  async function generateNarration() {
    setNarrating(true);
    try {
      const packet=JSON.parse(enginePacket);
      const response=await fetch("/api/admin/cms/narration",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:item.id,packet,voice:narratorVoice})});
      const result=await response.json();if(!response.ok) throw Error(result.error || "Narasi gagal.");
      packet.media.illustration_reel=result.illustration_reel;
      setEnginePacket(JSON.stringify(packet,null,2));
      toast.success("Narasi dibuat dan durasi adegan diselaraskan. Simpan draf sebelum render.");
    } catch(error) {toast.error(error instanceof Error ? error.message : "Narasi gagal.")}
    finally {setNarrating(false)}
  }
  async function generatePreview() {
    setGenerating(true);
    try {
      const response = await fetch("/api/admin/cms/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      toast[result.state === "READY_FOR_REVIEW" ? "success" : "error"](
        result.state === "READY_FOR_REVIEW"
          ? "Preview siap diperiksa editor"
          : (result.issues || [result.reason]).join(" "),
      );
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Engine gagal");
    } finally {
      setGenerating(false);
    }
  }
  const [sourceUrl, setSourceUrl] = useState(item.source_url || "");
  const [reelCoverUrl, setReelCoverUrl] = useState(String(meta.cover_url || ""));
  const [reelCoverSha, setReelCoverSha] = useState(String(meta.cover_sha256 || ""));
  const [factVerified, setFactVerified] = useState(
    meta.fact_check_status === "VERIFIED",
  );
  const [rightsCleared, setRightsCleared] = useState(
    meta.rights_status === "CLEARED",
  );
  const [coverOpen, setCoverOpen] = useState(false);
  const [mediaUrls, setMediaUrls] = useState(
    (item.assets || [])
      .filter((asset) => asset.url || asset.image_url || asset.video_url)
      .map((asset) => asset.video_url || asset.url || asset.image_url || "")
      .join("\n"),
  );
  const [sending, setSending] = useState(false);
  async function publishInstagram() {
    if (sending) return;
    setSending(true);
    try {
      if (!attempt || attempt.state === "FAILED") {
        const saved = await save("draft", false);
        if (!saved) return;
      }
      const response = await fetch("/api/admin/cms/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Publikasi gagal");
      toast.success(
        result.state === "PUBLISHED"
          ? "Konten diterbitkan di Instagram"
          : result.message || "Media sedang diproses Meta",
      );
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Publikasi gagal");
      onSaved();
    } finally {
      setSending(false);
    }
  }
  async function save(action: string, close = true) {
    let parsedPacket;
    try {
      parsedPacket = JSON.parse(enginePacket);
    } catch {
      toast.error("Source packet harus berupa JSON valid.");
      return false;
    }
    const response = await fetch("/api/admin/cms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        action,
        ...draft,
        source_url: sourceUrl,
        editorial_meta: {
          ...(parsedPacket ? { engine_packet: parsedPacket } : {}),
          fact_check_status: factVerified ? "VERIFIED" : "UNVERIFIED",
          rights_status: rightsCleared ? "CLEARED" : "PENDING",
          ...(item.format === "REEL" ? {cover_url:reelCoverUrl.trim() || null,cover_sha256:reelCoverSha.trim() || null} : {}),
        },
        assets:
          item.kind === "SOCIAL"
            ? mediaUrls
                .split(/\n+/)
                .map((url) => url.trim())
                .filter(Boolean)
                .map(
                  (url) =>
                    (item.assets || []).find(
                      (asset) =>
                        (asset.video_url || asset.url || asset.image_url) ===
                        url,
                    ) ||
                    (item.format === "REEL"
                      ? { type: "video", video_url: url }
                      : { type: "image", url }),
                )
            : undefined,
        hashtags: draft.hashtags
          .split(/[\s,]+/)
          .map((tag) => tag.replace(/^#/, ""))
          .filter(Boolean),
        scheduled_at: wibToIso(draft.scheduled_at),
      }),
    });
    const result = await response.json();
    if (!response.ok) {
      toast.error(result.error || "Konten gagal disimpan");
      return false;
    }
    if (close) {
      toast.success(
        action === "publish"
          ? "Artikel diterbitkan"
          : action === "schedule"
            ? "Instagram dijadwalkan"
            : "Perubahan disimpan",
      );
      onSaved();
    }
    return true;
  }
  async function deleteItem(reported = false) {
    if (managementBusy) return;
    const syncMeta = postedInstagram && !reported;
    if (!window.confirm(reported ? "Kamu mengonfirmasi posting telah dihapus di Instagram. Hapus dari CMS dan simpan catatan penghapusannya?" : syncMeta ? "Hapus permanen dari Instagram dan CMS? Artikel pasangan tetap disimpan. Jika Meta gagal, data CMS tetap disimpan." : "Hapus permanen konten ini?")) return;
    setManagementBusy(true);
    try {
      const response = await fetch("/api/admin/cms", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [item.id], sync_meta: syncMeta, instagram_deleted: reported }) });
      const result = await response.json();
      if (!response.ok || !result.results?.[0]?.ok) throw Error(result.results?.[0]?.error || result.error || "Konten gagal dihapus");
      toast.success(result.results[0].message); onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Penghapusan gagal"); }
    finally { setManagementBusy(false); }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="h-full w-full max-w-3xl overflow-y-auto border-l border-[#3A3A3E] bg-[#1B1B1E]">
          <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#3A3A3E] bg-[#1B1B1E]/95 p-5 backdrop-blur">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[.16em] text-[#C9C8CE]">
                {item.kind === "ARTICLE"
                  ? "Article editor"
                  : `${item.platforms?.join(", ")} · ${item.format}`}
              </div>
              <h2 className="mt-1 text-xl font-bold">Edit konten</h2>
            </div>
            <button
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl bg-[#26262A]"
            >
              <X size={16} />
            </button>
          </div>
          <div className="space-y-4 p-5">
            {postedInstagram && <div className="rounded-xl border border-[#3A3A3E] p-4 text-xs leading-relaxed text-[#C9C8CE]">Posting ini telah diterbitkan. Gunakan Aksi untuk hapus Instagram + CMS atau arsip. Artikel pasangan dikelola terpisah. {meta.archive_scope === "CMS_ONLY" ? "Arsip saat ini hanya di CMS; Instagram tetap tayang." : meta.archive_scope === "INSTAGRAM_REPORTED" ? "Arsip Instagram dicatat berdasarkan konfirmasi pengguna." : ""}</div>}
            {item.kind === "SOCIAL" &&
              ["DRAFT", "PENDING_REVIEW"].includes(item.status) && (
                <div className="rounded-xl border border-[#84102D]/50 bg-[#84102D]/10 p-4 text-xs">
                  <div className="font-bold">
                    Sports Desk engine ·{" "}
                    {String(meta.engine_state || "Belum dibuat")}
                  </div>
                  {Array.isArray(meta.engine_issues) && (
                    <ul className="mt-2 list-disc pl-4">
                      {meta.engine_issues.map((issue, index) => (
                        <li key={index}>{String(issue)}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2">
                    Research → klaim → montage video sumber, atau Reels ilustrasi dengan narasi → pemeriksaan editor. Jalur ilustrasi dapat memakai rekaman narasi atau narasi AI bila penyedia sudah tersambung.
                  </p>
                  <button
                    disabled={generating}
                    onClick={generatePreview}
                    className="mt-3 rounded border px-3 py-2"
                  >
                    {generating ? "Memproses..." : "Buat preview engine"}
                  </button>
                </div>
              )}
            {item.format === "REEL" && ["DRAFT", "PENDING_REVIEW"].includes(item.status) && <div className="space-y-3 rounded-xl border border-[#514237] p-4 text-xs">
              <p className="font-bold">Narasi dan musik Reels ilustrasi</p>
              <p className="text-[#C9C8CE]">Isi naskah setiap adegan di packet. Narasi AI otomatis menyesuaikan durasi. Unggah atau pilih musik berizin dan masukkan URL publik; narasi tetap dominan.</p>
              {illustratedAudio && <label className="block">Gerak visual
                <select aria-label="Gerak visual Reels" className="input mt-1" value={illustratedAudio.motion || "static"} onChange={e=>selectReelMotion(e.target.value as "static" | "photo-pan")}>
                  <option value="static">Ilustrasi tetap</option><option value="photo-pan">Foto bergerak halus</option>
                </select>
              </label>}
              <div className="flex gap-2"><select className="input" value={narratorVoice} onChange={e=>setNarratorVoice(e.target.value)}><option value="publisio-taradfs">Tara DFS · Publisio</option><option value="coral">Coral</option><option value="cedar">Cedar</option><option value="marin">Marin</option><option value="onyx">Onyx</option></select><button type="button" disabled={narrating} onClick={generateNarration} className="rounded border px-3">{narrating ? "Membuat..." : "Buat narasi AI"}</button></div>
              {illustratedAudio?.motion === "photo-pan" && illustratedAudio.scenes?.map((scene,index)=><label key={index} className="block">Cutout adegan {index+1} (PNG transparan, opsional)
                <input key={`cutout-${index}-${scene.cutout_url || ""}`} className="input mt-1" defaultValue={scene.cutout_url || ""} placeholder="https://.../subjek.png" onBlur={e=>{if(e.target.value.trim() !== (scene.cutout_url || "")) updateSceneCutout(index,e.target.value.trim())}} />
              </label>)}
              <button type="button" onClick={selectFreeMusic} className="rounded border px-3 py-2">Pakai musik gratis CC0 · Game Travel 1 (Piano)</button>
              {illustratedAudio?.music?.url && <audio controls className="w-full" src={illustratedAudio.music.url} />}
              {illustratedAudio?.audio_url && <audio controls className="w-full" src={illustratedAudio.audio_url} />}
              <input key={`music-url-${illustratedAudio?.music?.url || ""}`} className="input" defaultValue={illustratedAudio?.music?.url || ""} placeholder="URL musik HTTPS berizin" onBlur={e=>{if(e.target.value) updateMusic("url",e.target.value)}} />
              <input key={`music-credit-${illustratedAudio?.music?.credit || ""}`} className="input" defaultValue={illustratedAudio?.music?.credit || ""} placeholder="Kredit musik" onBlur={e=>{if(e.target.value) updateMusic("credit",e.target.value)}} />
              <input key={`music-rights-${illustratedAudio?.music?.rights_evidence || ""}`} className="input" defaultValue={illustratedAudio?.music?.rights_evidence || ""} placeholder="Bukti dan cakupan izin musik" onBlur={e=>{if(e.target.value) updateMusic("rights_evidence",e.target.value)}} />
              <label className="flex gap-2"><input key={`music-status-${illustratedAudio?.music?.rights_status || ""}`} type="checkbox" defaultChecked={illustratedAudio?.music?.rights_status === "CLEARED"} onChange={e=>updateMusic("rights_status",e.target.checked ? "CLEARED" : "PENDING")} /> Hak penggunaan musik sudah diperiksa</label>
              <label>Volume musik (0–30%) <input type="number" min="0" max="30" defaultValue={Math.round((illustratedAudio?.music?.volume ?? 0.12)*100)} onBlur={e=>updateMusic("volume",Number(e.target.value)/100)} className="input ml-2 w-24" /></label>
              {illustratedAudio?.music && <button type="button" onClick={removeMusic} className="block rounded border px-3 py-2">Hapus musik dari packet</button>}
            </div>}
            <Field label="Source packet / claim ledger (JSON)">
              <textarea
                value={enginePacket}
                onChange={(e) => setEnginePacket(e.target.value)}
                className="textarea min-h-48 font-mono text-[11px]"
              />
              <p className="text-[10px] text-[#8A8375]">
                Simpan sebelum membuat preview. Untuk Reels, isi video_sources
                dan scenes untuk montage. Untuk ilustrasi, isi media.illustration_reel: audio_url, audio_credit, audio_rights CLEARED, audio_evidence, dan scenes berisi image_url, image_credit, rights_evidence, start, end, narration, claim_ids. Gunakan URL HTTPS publik. Waktu dimulai dari 0 dan berurutan. Simpan draf lalu buat preview. Narasi dan gambar perlu disiapkan terlebih dahulu.
                Untuk carousel, siapkan cover kolase editorial sesuai gaya
                Stadione; foto sumber saja belum menjadi cover siap terbit.
              </p>
            </Field>
            <Field label="Judul">
              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="input"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kategori">
                <input
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                  className="input"
                />
              </Field>
              <Field label="Jadwal tayang (WIB)">
                <input
                  type="datetime-local"
                  value={draft.scheduled_at}
                  onChange={(e) =>
                    setDraft({ ...draft, scheduled_at: e.target.value })
                  }
                  className="input"
                />
              </Field>
            </div>
            <Field label="URL sumber primer">
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="input"
                placeholder="https://..."
              />
            </Field>
            {item.kind === "ARTICLE" ? (
              <>
                <Field label="Ringkasan">
                  <textarea
                    value={draft.excerpt}
                    onChange={(e) =>
                      setDraft({ ...draft, excerpt: e.target.value })
                    }
                    className="textarea min-h-24"
                  />
                </Field>
                <Field label="Isi artikel / brief (HTML)">
                  <textarea
                    value={draft.body}
                    onChange={(e) =>
                      setDraft({ ...draft, body: e.target.value })
                    }
                    className="textarea min-h-[360px] font-mono text-[11px]"
                  />
                </Field>
              </>
            ) : (
              <>
                <button
                  onClick={() => setCoverOpen(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#84102D]/50 bg-[#84102D]/10 px-3 text-[11px] font-bold text-[#F8F7F4]"
                >
                  <Sparkles size={14} />
                  Buat cover film dari foto asli
                </button>
                <Field label="Caption">
                  <textarea
                    value={draft.caption}
                    onChange={(e) =>
                      setDraft({ ...draft, caption: e.target.value })
                    }
                    className="textarea min-h-36"
                  />
                </Field>
                <Field label="Hashtag">
                  <input
                    value={draft.hashtags}
                    onChange={(e) =>
                      setDraft({ ...draft, hashtags: e.target.value })
                    }
                    className="input"
                    placeholder="#Stadione #OlahragaIndonesia"
                  />
                </Field>
                <Field
                  label={
                    item.format === "REEL"
                      ? "URL video MP4 publik (HTTPS)"
                      : item.format === "CAROUSEL"
                        ? "URL gambar JPEG publik, satu per baris (2–10)"
                        : "URL gambar JPEG publik (HTTPS)"
                  }
                >
                  <textarea
                    value={mediaUrls}
                    onChange={(e) => setMediaUrls(e.target.value)}
                    className="textarea min-h-24"
                    placeholder="https://.../media.jpg"
                  />
                </Field>
                {item.format === "REEL" && <div className="space-y-2 rounded-xl border border-[#3A3A3E] p-3"><p className="font-bold">Cover Reels</p><input className="input" value={reelCoverUrl} onChange={e=>setReelCoverUrl(e.target.value)} placeholder="URL JPEG cover publik (HTTPS)"/><input className="input" value={reelCoverSha} onChange={e=>setReelCoverSha(e.target.value)} placeholder="SHA-256 berkas cover"/><p className="text-xs text-[#8A8375]">Cover dipakai saat membuat kontainer Meta; checksum wajib cocok.</p>{reelCoverUrl && <img src={reelCoverUrl} alt="Preview cover Reels" className="max-h-72 rounded-lg" />}</div>}
                {item.format === "REEL" && item.assets?.[0]?.video_url && (
                  <video controls playsInline className="max-h-[600px] rounded-xl" src={item.assets[0].video_url} />
                )}
                {item.format === "CAROUSEL" && (
                  <div>
                    <div className="mb-2 text-[11px] font-bold text-[#C9C8CE]">
                      Preview struktur carousel
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-2">
                      {(item.assets || []).map((asset, index) => (
                        <SlidePreview key={index} asset={asset} index={index} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            <div className="space-y-2 rounded-xl border border-[#3A3A3E] bg-[#101010] p-3 text-[10px] leading-5">
              <div className="text-[#C9C8CE]">
                Gate publikasi · perlu fakta dan aset yang lolos pengecekan
              </div>
              <label className="flex items-start gap-2 text-[#8A8375]">
                <input
                  type="checkbox"
                  checked={factVerified}
                  onChange={(e) => setFactVerified(e.target.checked)}
                  className="mt-1 accent-[#84102D]"
                />
                Fakta utama, nama, angka/kutipan, dan konteks sudah dicocokkan
                dengan sumber primer.
              </label>
              <label className="flex items-start gap-2 text-[#8A8375]">
                <input
                  type="checkbox"
                  checked={rightsCleared}
                  onChange={(e) => setRightsCleared(e.target.checked)}
                  className="mt-1 accent-[#84102D]"
                />
                Foto/video adalah milik sendiri atau izin penggunaan, kredit,
                dan cakupannya sudah dicatat.
              </label>
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-[#C9C8CE] underline"
                >
                  Buka sumber
                </a>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[#3A3A3E] pt-4">
              {attempt && (
                <span className="text-[10px] text-[#C9C8CE]">
                  Meta: {attempt.state}
                  {attempt.error_message ? ` · ${attempt.error_message}` : ""}
                </span>
              )}
              <details className="relative ml-auto">
                <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-xl bg-[#84102D] px-5 text-xs font-bold text-white">
                  Aksi <ChevronDown size={15} />
                </summary>
                <div className="absolute bottom-12 right-0 z-20 grid min-w-64 gap-1 rounded-xl border border-[#3A3A3E] bg-[#101010] p-2 shadow-2xl">
                  {!editingLocked && <>
                  <Action
                    label="Simpan draf"
                    icon={Pencil}
                    onClick={() => save("draft")}
                    pending={pending}
                  />
                  <Action
                    label="Setujui preview engine"
                    icon={CheckCircle2}
                    onClick={() => save("approve")}
                    pending={pending}
                  />
                  <Action
                    label="Kirim review"
                    icon={Send}
                    onClick={() => save("review")}
                    pending={pending}
                  />
                  {item.kind === "SOCIAL" &&
                    schedulerEnabled &&
                    (item.platforms || []).includes("INSTAGRAM") && (
                      <Action
                        label="Jadwalkan"
                        icon={Clock3}
                        onClick={() => save("schedule")}
                        pending={pending}
                        disabled={!draft.scheduled_at}
                      />
                    )}
                  {item.kind === "ARTICLE" && (
                    <Action
                      label="Publish"
                      icon={CheckCircle2}
                      onClick={() => save("publish")}
                      pending={pending}
                    />
                  )}
                  </>}
                  {item.kind === "SOCIAL" && !postedInstagram &&
                    (item.platforms || []).includes("INSTAGRAM") &&
                    !["PUBLISHED", "ARCHIVED"].includes(item.status) &&
                    !["PUBLISHING", "PUBLISHED", "UNCERTAIN"].includes(
                      attempt?.state || "",
                    ) && (
                      <Action
                        label={
                          attempt?.state === "PROCESSING"
                            ? "Lanjutkan publikasi"
                            : "Publikasikan ke Instagram"
                        }
                        icon={CheckCircle2}
                        onClick={publishInstagram}
                        pending={pending || sending}
                      />
                    )}
                  {item.status === "ARCHIVED" ? <Action label="Pulihkan arsip CMS" icon={Archive} onClick={() => void manageArchive("restore")} pending={managementBusy} /> : <Action label={postedInstagram ? "Arsip CMS saja" : "Arsipkan"} icon={Archive} onClick={() => { if (!postedInstagram || window.confirm("Arsip di CMS saja? Posting Instagram tetap tayang.")) void manageArchive("archive"); }} pending={managementBusy} />}
                  {postedInstagram && <>
                    <Action label="Arsip di Instagram…" icon={ExternalLink} onClick={() => { setRemoteAction("archive"); setRemoteConfirmed(false); }} pending={managementBusy} />
                    <Action label="Sudah dihapus di Instagram…" icon={Trash2} onClick={() => { setRemoteAction("delete"); setRemoteConfirmed(false); }} pending={managementBusy} />
                  </>}
                  <button
                    onClick={() => void deleteItem()}
                    disabled={
                      pending || managementBusy ||
                      ["SCHEDULED", "PUBLISHING"].includes(item.status)
                    }
                    className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-30"
                  >
                    <Trash2 size={14} />
                    {postedInstagram ? "Hapus Instagram/Facebook + CMS" : "Hapus permanen"}
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>
      {remoteAction && <SimpleModal title={remoteAction === "archive" ? "Arsip posting Instagram" : "Konfirmasi posting sudah dihapus"} onClose={() => setRemoteAction(null)}>
        <p className="text-xs leading-relaxed text-[#C9C8CE]">{remoteAction === "archive" ? "Instagram belum menyediakan arsip lewat API. Buka posting di aplikasi Instagram, pilih menu titik tiga lalu Arsipkan. Setelah selesai, centang konfirmasi untuk mencatat arsip di CMS." : "Gunakan ini hanya jika kamu sudah menghapus posting lewat Instagram. Konfirmasi ini dicatat sebagai laporan kamu, bukan verifikasi otomatis dari Meta."}</p>
        <a href={item.external_url || "https://www.instagram.com/stadione.id/"} target="_blank" rel="noreferrer" className="my-4 inline-block text-xs font-bold underline">Buka Instagram</a>
        <label className="flex gap-2 text-xs"><input type="checkbox" checked={remoteConfirmed} onChange={e => setRemoteConfirmed(e.target.checked)} className="accent-[#84102D]" />Saya sudah {remoteAction === "archive" ? "mengarsipkan" : "menghapus"} posting ini di Instagram.</label>
        <button disabled={!remoteConfirmed || managementBusy} onClick={() => remoteAction === "archive" ? void manageArchive("archive", true) : void deleteItem(true)} className="mt-5 rounded-xl bg-[#84102D] px-4 py-3 text-xs font-bold disabled:opacity-40">{managementBusy ? "Memproses…" : remoteAction === "archive" ? "Catat arsip Instagram" : "Hapus dari CMS"}</button>
      </SimpleModal>}
      {coverOpen && (
        <CoverModal
          item={item}
          onClose={() => setCoverOpen(false)}
          onDone={() => {
            setCoverOpen(false);
            onSaved();
          }}
        />
      )}
    </>
  );
}

function SlidePreview({ asset, index }: { asset: Asset; index: number }) {
  const [zoomed, setZoomed] = useState(false);
  const renderedUrl = asset.url || null;
  const previewUrl = renderedUrl;
  useEffect(() => {
    if (!zoomed) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomed(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [zoomed]);
  return (
    <>
      <button
        type="button"
        onClick={() => previewUrl && setZoomed(true)}
        disabled={!previewUrl}
        aria-label={`Perbesar slide ${index + 1}`}
        title={previewUrl ? "Klik untuk memperbesar" : undefined}
        className={`relative aspect-[4/5] w-44 shrink-0 overflow-hidden rounded-2xl border border-[#3A3A3E] bg-[#eee9dd] text-[#191714] ${renderedUrl ? "" : "p-4"}`}
      >
        {renderedUrl ? (
          <img
            src={renderedUrl}
            alt={`Preview slide ${index + 1}`}
            className="h-full w-full object-cover"
          />
        ) : null}
        {!renderedUrl && (
          <div
            className="relative flex h-full flex-col justify-center gap-3 text-left"
          >
            <div className="text-[8px] font-bold uppercase tracking-[.16em] opacity-70">
              Slide {index + 1} · Belum dirender
            </div>
            <div className="text-xs leading-relaxed">
              Buat preview engine untuk melihat hasil akhir cover kolase dan halaman artikel koran.
            </div>
          </div>
        )}
        {previewUrl && (
          <span className="absolute bottom-2 right-2 rounded-lg bg-black/70 px-2 py-1 text-[9px] font-bold text-white backdrop-blur-sm">
            Perbesar
          </span>
        )}
      </button>
      {zoomed && previewUrl && (
        <div
          className="fixed inset-0 z-[80] flex flex-col bg-black/95 p-4 sm:p-8"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setZoomed(false);
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-3 text-white">
            <div className="text-sm font-bold">Slide {index + 1}</div>
            <div className="flex items-center gap-2">
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-white/20 px-3 py-2 text-xs font-bold"
              >
                Buka ukuran asli
              </a>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="grid h-10 w-10 place-items-center rounded-xl bg-white/10"
                aria-label="Tutup preview"
              >
                <X size={18} />
              </button>
            </div>
          </div>
          <div
            className="flex min-h-0 flex-1 items-center justify-center"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setZoomed(false);
            }}
          >
            <img
              src={previewUrl}
              alt={`Slide ${index + 1} ukuran besar`}
              className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </>
  );
}

function CoverModal({
  item,
  onClose,
  onDone,
}: {
  item: ContentItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState("");
  const [credit, setCredit] = useState("");
  const [permissionScope, setPermissionScope] = useState("");
  const [headline, setHeadline] = useState(item.title);
  const [style, setStyle] = useState("drama");
  const [permission, setPermission] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(
    () => () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
    [objectUrl],
  );
  useEffect(() => {
    if (!objectUrl || !canvasRef.current) return;
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const width = 1080,
        height = 1350;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#101010";
      ctx.fillRect(0, 0, width, height);
      const scale = Math.max(width / img.width, height / img.height),
        drawW = img.width * scale,
        drawH = img.height * scale;
      ctx.save();
      ctx.filter =
        style === "mono"
          ? "grayscale(1) contrast(1.12) brightness(.88)"
          : style === "burgundy"
            ? "contrast(1.08) saturate(.72) sepia(.12)"
            : "contrast(1.12) saturate(.82) brightness(.9)";
      ctx.drawImage(
        img,
        (width - drawW) / 2,
        (height - drawH) / 2,
        drawW,
        drawH,
      );
      ctx.restore();
      const wash = ctx.createLinearGradient(0, 0, width, height);
      wash.addColorStop(0, "rgba(10,8,8,.08)");
      wash.addColorStop(
        0.48,
        style === "burgundy" ? "rgba(92,8,29,.14)" : "rgba(10,10,10,.16)",
      );
      wash.addColorStop(1, "rgba(8,7,8,.92)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);
      const bottom = ctx.createLinearGradient(0, height * 0.42, 0, height);
      bottom.addColorStop(0, "rgba(10,9,9,0)");
      bottom.addColorStop(1, "rgba(10,9,9,.94)");
      ctx.fillStyle = bottom;
      ctx.fillRect(0, 0, width, height);
      const vignette = ctx.createRadialGradient(
        width / 2,
        height / 2,
        height * 0.15,
        width / 2,
        height / 2,
        height * 0.76,
      );
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,.28)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#C9C8CE";
      ctx.fillRect(74, 82, 5, 74);
      ctx.fillStyle = "#F8F7F4";
      ctx.font = "700 25px Arial, sans-serif";
      ctx.letterSpacing = "7px";
      ctx.fillText("STADIONE  /  SPORTS DESK", 99, 111);
      ctx.font = "500 18px Arial, sans-serif";
      ctx.letterSpacing = "5px";
      ctx.fillStyle = "#D0C5B1";
      ctx.fillText("THE MOMENT · THE STORY", 80, 870);
      const words = headline.trim().split(/\s+/);
      const lines: string[] = [];
      let line = "";
      ctx.font = "700 86px Georgia, serif";
      words.forEach((word) => {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > 920 && line) {
          lines.push(line);
          line = word;
        } else line = next;
      });
      if (line) lines.push(line);
      let y = Math.min(1010, 930 + Math.max(0, 3 - lines.length) * 46);
      ctx.fillStyle = "#F8F7F4";
      ctx.font = "700 86px Georgia, serif";
      lines.slice(0, 4).forEach((text) => {
        ctx.fillText(text, 78, y);
        y += 96;
      });
      ctx.fillStyle = "#A51A3A";
      ctx.fillRect(80, y + 9, 92, 7);
      ctx.font = "500 17px Arial, sans-serif";
      ctx.letterSpacing = "3px";
      ctx.fillStyle = "#D1C9BC";
      ctx.fillText("FAKTA · KONTEKS · KOMUNITAS", 80, y + 64);
      // Light, even film grain; the source photograph remains recognizable and unaltered in identity.
      let seed = 823;
      ctx.fillStyle = "rgba(245,240,232,.10)";
      for (let i = 0; i < 1100; i++) {
        seed = (seed * 16807) % 2147483647;
        const x = seed % width;
        seed = (seed * 16807) % 2147483647;
        const py = seed % height;
        ctx.fillRect(x, py, 2, 2);
      }
    };
    img.src = objectUrl;
  }, [objectUrl, headline, style]);
  async function upload(role: string, blob: Blob) {
    const body = new FormData();
    body.append("itemId", item.id);
    body.append("role", role);
    body.append("credit", credit);
    body.append("permissionScope", permissionScope);
    body.append("permissionConfirmed", String(permission));
    body.append("template", `film-poster-${style}-v1`);
    body.append(
      "file",
      blob,
      role === "original" ? file?.name || "original.jpg" : "stadione-cover.jpg",
    );
    const response = await fetch("/api/admin/cms/cover", {
      method: "POST",
      body,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unggah aset gagal");
  }
  async function save() {
    if (
      !file ||
      !credit.trim() ||
      !permissionScope.trim() ||
      !permission ||
      !canvasRef.current
    )
      return toast.error(
        "Foto, kredit, cakupan izin, dan konfirmasi wajib ada.",
      );
    setSaving(true);
    try {
      const cover = await new Promise<Blob>((resolve, reject) =>
        canvasRef.current!.toBlob(
          (blob) =>
            blob ? resolve(blob) : reject(new Error("Render cover gagal")),
          "image/jpeg",
          0.92,
        ),
      );
      await upload("original", file);
      await upload("cover", cover);
      toast.success("Cover dan foto asli tersimpan bersama kreditnya.");
      onDone();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Cover gagal disimpan",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/85 p-0 backdrop-blur sm:items-center sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[96vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl border border-[#3A3A3E] bg-[#1B1B1E] p-4 sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C9C8CE]">
              Photo-led cover · 4:5
            </div>
            <h2 className="mt-1 text-xl font-bold">
              Cover film dari foto asli
            </h2>
            <p className="mt-1 text-xs text-[#8A8375]">
              Grade warna, crop tengah, vignette, grain halus, tipografi serif.
              Tidak menghasilkan atau mengubah identitas orang.
            </p>
          </div>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl bg-[#26262A]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-h-64 items-center justify-center rounded-2xl border border-[#3A3A3E] bg-[#101010] p-3">
            {file ? (
              <canvas
                ref={canvasRef}
                className="max-h-[58vh] w-auto max-w-full rounded-lg object-contain"
              />
            ) : (
              <div className="text-center text-xs text-[#9A99A1]">
                Pilih foto asli untuk melihat preview cover
              </div>
            )}
          </div>
          <div className="space-y-3">
            <Field label="Foto asli (JPEG/PNG/WebP, max 10 MB)">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const next = e.target.files?.[0] || null;
                  setFile(next);
                  setObjectUrl(next ? URL.createObjectURL(next) : "");
                }}
                className="block w-full text-[10px] text-[#C9C8CE] file:mr-2 file:rounded-lg file:border-0 file:bg-[#84102D] file:px-3 file:py-2 file:text-[10px] file:font-bold file:text-white"
              />
            </Field>
            <Field label="Judul cover">
              <textarea
                value={headline}
                onChange={(e) => setHeadline(e.target.value.slice(0, 70))}
                className="textarea min-h-20"
              />
            </Field>
            <Field label="Color grade">
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="input"
              >
                <option value="drama">Cinematic drama</option>
                <option value="mono">Monochrome + cream</option>
                <option value="burgundy">Burgundy editorial</option>
              </select>
            </Field>
            <Field label="Kredit / asal foto">
              <input
                value={credit}
                onChange={(e) => setCredit(e.target.value)}
                className="input"
                placeholder="Nama fotografer · pemilik · sumber"
              />
            </Field>
            <Field label="Cakupan izin">
              <input
                value={permissionScope}
                onChange={(e) => setPermissionScope(e.target.value)}
                className="input"
                placeholder="Contoh: retouch & repost IG, FB, situs"
              />
            </Field>
            <label className="flex items-start gap-2 text-[10px] leading-4 text-[#8A8375]">
              <input
                type="checkbox"
                checked={permission}
                onChange={(e) => setPermission(e.target.checked)}
                className="mt-0.5 accent-[#84102D]"
              />
              Saya memiliki foto ini atau sudah mengantongi izin penggunaan dan
              penyuntingan.
            </label>
            <button
              onClick={save}
              disabled={
                saving ||
                !file ||
                !credit.trim() ||
                !permissionScope.trim() ||
                !permission
              }
              className="h-11 w-full rounded-xl bg-[#84102D] text-xs font-bold disabled:opacity-40"
            >
              {saving
                ? "Menyimpan foto & cover..."
                : "Simpan cover dan foto asli"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[11px] font-bold text-[#C9C8CE]">
        {label}
      </span>
      {children}
    </label>
  );
}
function Action({
  label,
  icon: Icon,
  onClick,
  pending,
  primary,
  disabled,
}: {
  label: string;
  icon: typeof FileText;
  onClick: () => void;
  pending: boolean;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={pending || disabled}
      className={`inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[11px] font-bold disabled:opacity-35 ${primary ? "bg-[#84102D] text-white" : "border border-[#3A3A3E] bg-[#101010] text-[#C9C8CE]"}`}
    >
      <Icon size={14} /> {label}
    </button>
  );
}
function Empty({
  icon: Icon,
  text,
  spin,
}: {
  icon: typeof FileText;
  text: string;
  spin?: boolean;
}) {
  return (
    <div className="px-5 py-16 text-center">
      <Icon
        size={24}
        className={`mx-auto text-[#9A99A1] ${spin ? "animate-spin" : ""}`}
      />
      <p className="mt-3 text-xs font-bold text-[#9A99A1]">{text}</p>
    </div>
  );
}
function SimpleModal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full max-h-[90dvh] overflow-y-auto ${wide ? "max-w-2xl" : "max-w-md"} rounded-t-3xl border border-[#3A3A3E] bg-[#1B1B1E] p-5 sm:rounded-3xl`}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-xl bg-[#26262A]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
