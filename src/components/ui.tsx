import { motion } from "framer-motion";
import { STATUS_STYLE } from "@/lib/types";

export const ease = [0.2, 0.8, 0.3, 1] as const;

export function money(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

export function Mark({ size = 30, tone = "var(--color-vermilion)" }: { size?: number; tone?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <path
        d="M4 5 H28 L32 13 C30 18.5 28 18.5 26 13 C24 18.5 22 18.5 20 13 C18 18.5 16 18.5 14 13 C12 18.5 10 18.5 8 13 C6 18.5 4 18.5 2 13 Z"
        fill={tone}
      />
      <path d="M4 5 H16 L14 13 C12 18.5 10 18.5 8 13 C6 18.5 4 18.5 2 13 Z" fill="currentColor" opacity="0.55" />
      <rect x="9" y="19.5" width="14" height="10.5" fill="currentColor" opacity="0.9" />
      <rect x="11" y="22" width="10" height="1.4" fill={tone} />
      <rect x="11" y="25" width="7" height="1.4" fill={tone} />
    </svg>
  );
}

export function StatusPill({ status, big = false }: { status: string; big?: boolean }) {
  const s = STATUS_STYLE[status] ?? { bg: "bg-ink/10", fg: "text-ink-soft" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${s.bg} ${s.fg} micro-sm px-2 ${
        big ? "py-1.5" : "py-1"
      } whitespace-nowrap`}
    >
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function Kpi({
  label,
  value,
  sub,
  tone = "ink",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "ink" | "vermilion" | "ledger" | "amber";
}) {
  const color =
    tone === "vermilion"
      ? "text-vermilion"
      : tone === "ledger"
        ? "text-ledger"
        : tone === "amber"
          ? "text-amber"
          : "text-ink";
  return (
    <div className="py-5 border-r border-ink/12 pr-5 last:border-r-0">
      <div className="micro text-taupe">{label}</div>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease }}
        className={`font-display tracking-[-0.04em] leading-[0.95] mt-2 text-[clamp(26px,2.8vw,40px)] tabular-nums`}
      >
        <span className={color}>{value}</span>
      </motion.div>
      {sub && <div className="micro-sm text-taupe mt-1.5">{sub}</div>}
    </div>
  );
}

export function SectionHead({
  index,
  title,
  desc,
  right,
}: {
  index: string;
  title: string;
  desc?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-3 mb-5">
      <div className="flex items-start gap-3">
        <span className="micro text-vermilion mt-1.5">{index}</span>
        <div>
          <h2 className="font-display text-[clamp(20px,2.4vw,30px)] leading-none tracking-[-0.03em]">{title}</h2>
          {desc && <p className="text-[13px] text-taupe mt-2 max-w-[62ch] leading-[1.55]">{desc}</p>}
        </div>
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Empty({ title, note }: { title: string; note?: string }) {
  return (
    <div className="border border-dashed border-ink/25 bg-kraft/40 py-12 px-6 text-center">
      <div className="micro text-taupe">Nothing here</div>
      <div className="font-display text-[18px] mt-2 tracking-tight">{title}</div>
      {note && <p className="text-[13px] text-taupe mt-2 max-w-[46ch] mx-auto leading-[1.6]">{note}</p>}
    </div>
  );
}

export function Row({ children, i = 0 }: { children: React.ReactNode; i?: number }) {
  return (
    <motion.tr
      initial={{ opacity: 0, y: -8, clipPath: "inset(0 0 100% 0)" }}
      animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
      transition={{ delay: Math.min(i * 0.035, 0.4), duration: 0.35, ease }}
      className="border-b border-ink/12 hover:bg-vermilion/5 transition-colors"
    >
      {children}
    </motion.tr>
  );
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

export function Th({ children, align = "left" }: { children: React.ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <th className={`micro text-taupe font-normal py-2.5 px-3 border-b border-ink/30 ${ALIGN[align]} whitespace-nowrap`} scope="col">
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  mono = false,
}: {
  children: React.ReactNode;
  align?: "left" | "right" | "center";
  mono?: boolean;
}) {
  return (
    <td className={`py-3 px-3 align-middle ${ALIGN[align]} ${mono ? "font-mono text-[13px]" : "text-[13.5px]"}`}>
      {children}
    </td>
  );
}
