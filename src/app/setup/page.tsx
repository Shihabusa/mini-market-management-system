"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, ChevronLeft, Copy, FileCode2, Folder } from "lucide-react";
import { CS_FILES, GITHUB_STEPS, RUN_STEPS } from "@/lib/csharp";
import { Mark, SectionHead, ease } from "@/components/ui";

type Tab = "source" | "run" | "github";

export default function SetupPage() {
  const [tab, setTab] = useState<Tab>("source");
  const [active, setActive] = useState(CS_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const file = useMemo(() => CS_FILES.find((f) => f.path === active) ?? CS_FILES[0], [active]);
  const lines = file.code.replace(/\n$/, "").split("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(file.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const groups = useMemo(() => {
    const g: Record<string, typeof CS_FILES> = {};
    for (const f of CS_FILES) {
      const dir = f.path.includes("/") ? f.path.split("/")[0] + "/" : "root";
      (g[dir] ??= []).push(f);
    }
    return g;
  }, []);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50">
        <div className="h-11 bg-ink text-paper flex items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-paper hover:text-vermilion-light transition-colors">
            <ChevronLeft size={14} />
            <span className="font-display text-[15px] tracking-tight">MINI&nbsp;MARKET</span>
          </Link>
          <nav className="flex items-center gap-4">
            <Link href="/setup/bn" className="bn text-[12px] text-vermilion-light hover:text-paper transition-colors">
              বাংলা গাইড
            </Link>
            <Link href="/" className="micro-sm text-paper/70 hover:text-vermilion-light transition-colors">
              Login&nbsp;portal
            </Link>
            <Link href="/workspace" className="micro-sm text-paper/70 hover:text-vermilion-light transition-colors">
              Web&nbsp;workspace
            </Link>
          </nav>
        </div>
        <div className="awning h-3" />
      </header>

      {/* hero */}
      <section className="px-5 sm:px-10 lg:px-14 py-10 lg:py-14 border-b border-ink/20 grain relative">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className="bg-vermilion text-white micro px-2.5 py-1.5 -rotate-[1.5deg] inline-block">
            Deliverable
          </span>
          <span className="micro text-taupe">C# · Windows Forms · SQL Server · VS Code</span>
        </div>
        <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-8 items-end">
          <div>
            <h1 className="font-display leading-[0.86] tracking-[-0.035em] text-[clamp(30px,4.6vw,62px)] break-words">
              RUN THE DESKTOP
              <br />
              BUILD ON <span className="text-vermilion">YOUR OWN</span>
              <br />
              MACHINE.
            </h1>
            <p className="mt-6 max-w-[58ch] text-[15px] leading-relaxed text-ink-soft">
              The full Windows Forms solution sits in this repository as browsable source: the unified login portal with
              role routing, all three dashboards, the ADO.NET layer with the checkout transaction, and the SQL Server
              script that creates the five tables. Below it — the exact steps to build it in VS Code, and how to
              structure and publish the GitHub repository.
            </p>
          </div>
          <div className="border border-ink/20 bg-kraft/50 p-5">
            <div className="micro text-taupe">Fastest path</div>
            <ol className="mt-3 space-y-2 text-[13.5px] leading-[1.55]">
              {[
                "Install .NET 8 SDK + SQL Server Express",
                "Run Database/MiniMarket.sql in SSMS",
                "Open the folder in VS Code → Run Task → build",
                "F5 · sign in as owner / owner123",
              ].map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="font-mono text-[12px] text-vermilion">{String(i + 1).padStart(2, "0")}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* tabs */}
      <div className="sticky top-11 z-40 bg-paper/95 backdrop-blur-sm border-b border-ink/20 px-5 sm:px-10 lg:px-14">
        <div className="flex gap-0 overflow-x-auto">
          {(
            [
              ["source", "Source browser"],
              ["run", "Run on your computer"],
              ["github", "GitHub structure & go-live"],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`micro px-4 sm:px-6 py-4 whitespace-nowrap border-b-2 transition-colors ${
                tab === k ? "border-vermilion text-vermilion" : "border-transparent text-taupe hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <main className="px-5 sm:px-10 lg:px-14 py-10">
        {/* ------------------------------------------------ SOURCE */}
        {tab === "source" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
            <SectionHead
              index="S.1"
              title="MiniMarketManagement/"
              desc="Every file the desktop application is built from, exactly as it should appear in your repository."
              right={<span className="micro text-taupe">{CS_FILES.length} files</span>}
            />

            <div className="grid lg:grid-cols-[260px_1fr] gap-6">
              <nav className="lg:sticky lg:top-[132px] self-start">
                {Object.entries(groups).map(([dir, files]) => (
                  <div key={dir} className="mb-5">
                    <div className="flex items-center gap-2 micro text-taupe mb-2">
                      {dir === "root" ? <FileCode2 size={12} /> : <Folder size={12} />}
                      {dir}
                    </div>
                    <ul className="space-y-0.5">
                      {files.map((f) => (
                        <li key={f.path}>
                          <button
                            onClick={() => setActive(f.path)}
                            className={`w-full text-left font-mono text-[12.5px] px-2.5 py-2 border-l-2 transition-colors ${
                              active === f.path
                                ? "border-vermilion bg-vermilion/8 text-vermilion-dark"
                                : "border-ink/15 text-ink-soft hover:border-ink hover:bg-ink/5"
                            }`}
                          >
                            {f.path.includes("/") ? f.path.split("/").pop() : f.path}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>

              <section className="min-w-0">
                <div className="border border-ink/25 bg-ink">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-paper/15">
                    <div className="min-w-0">
                      <div className="font-mono text-[13px] text-paper">{file.path}</div>
                      <div className="micro-sm text-taupe-2 mt-1">{file.note}</div>
                    </div>
                    <button
                      onClick={copy}
                      className="flex items-center gap-2 micro-sm px-2.5 py-2 border border-paper/25 text-paper/80 hover:bg-paper/10 transition-colors"
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      {copied ? "Copied" : "Copy file"}
                    </button>
                  </div>

                  <div className="overflow-auto max-h-[70vh]">
                    <table className="w-full border-collapse">
                      <tbody>
                        {lines.map((l, i) => (
                          <tr key={i} className="hover:bg-paper/6">
                            <td className="select-none w-[46px] pr-3 text-right align-top font-mono text-[11px] text-paper/30 py-[1px] sticky left-0 bg-ink">
                              {i + 1}
                            </td>
                            <td className="pl-3 pr-5 align-top font-mono text-[12.5px] leading-[1.55] text-paper/88 whitespace-pre">
                              {l || " "}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-4 py-2.5 border-t border-paper/15 micro-sm text-paper/45">
                    {lines.length} lines · {file.lang}
                  </div>
                </div>

                <div className="mt-6 grid sm:grid-cols-3 gap-4">
                  {CS_FILES.slice(0, 3).map((f) => (
                    <button
                      key={f.path}
                      onClick={() => setActive(f.path)}
                      className="text-left border border-ink/20 p-4 hover:border-ink transition-colors bg-paper-2"
                    >
                      <div className="micro text-vermilion">{f.lang}</div>
                      <div className="font-mono text-[13px] mt-1.5 break-all">{f.path}</div>
                      <p className="text-[12.5px] text-taupe mt-2 leading-[1.55]">{f.note}</p>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {/* ------------------------------------------------ RUN */}
        {tab === "run" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
            <SectionHead
              index="S.2"
              title="Run it on your own computer"
              desc="End-to-end instructions for a Windows machine, with the VS Code route alongside Visual Studio."
              right={<span className="micro text-taupe">{RUN_STEPS.length} steps</span>}
            />

            <div className="grid lg:grid-cols-2 gap-x-10 gap-y-8">
              {RUN_STEPS.map((s, i) => (
                <motion.section
                  key={s.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ delay: i * 0.05, duration: 0.4, ease }}
                  className="border-t-2 border-ink pt-4"
                >
                  <div className="flex items-baseline gap-3">
                    <span className="font-display text-[34px] leading-none text-vermilion tracking-tight">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-display text-[18px] tracking-tight">{s.title.replace(/^\d+\s·\s/, "")}</h3>
                  </div>
                  <ul className="mt-4 space-y-2.5">
                    {s.body.map((b) => (
                      <li key={b} className="flex gap-3 text-[13.5px] leading-[1.6] text-ink-soft">
                        <span className="text-vermilion mt-1.5 h-1.5 w-1.5 shrink-0 bg-vermilion" />
                        <span className={/dotnet|git |npm |Server=/.test(b) ? "font-mono text-[12.5px]" : ""}>{b}</span>
                      </li>
                    ))}
                  </ul>
                </motion.section>
              ))}
            </div>

            <div className="mt-12 border border-ink/25 bg-ink text-paper p-6">
              <div className="micro text-vermilion-light">Terminal cheat sheet</div>
              <pre className="mt-3 font-mono text-[12.5px] leading-[1.9] text-paper/85 overflow-x-auto">
{`# 1. clone and enter the project
git clone https://github.com/<your-user>/MiniMarketManagement.git
cd MiniMarketManagement

# 2. create the database (or press F5 on Database/MiniMarket.sql in SSMS)
sqlcmd -S .\\SQLEXPRESS -i Database\\MiniMarket.sql

# 3. build + run from VS Code, or straight from a terminal
dotnet build MiniMarket.csproj
dotnet run   --project MiniMarket.csproj

# 4. the web edition (this site) — any OS
npm install
npx drizzle-kit push      # applies src/db/schema.ts to PostgreSQL
npm run dev               # http://localhost:3000`}
              </pre>
            </div>

            <div className="mt-8 grid sm:grid-cols-3 gap-5">
              {[
                ["Windows Forms", "Native Windows UI. Best fidelity for the proposal; requires a Windows machine."],
                ["SQL Server", "LocalDB for development, Express for the shop PC, Azure SQL for a hosted backend."],
                ["VS Code", "C# Dev Kit gives you the same IntelliSense and F5 debugging as Visual Studio."],
              ].map(([t, d]) => (
                <div key={t} className="border border-ink/20 p-4 bg-paper-2">
                  <div className="font-display text-[15px] tracking-tight">{t}</div>
                  <p className="text-[12.5px] text-taupe mt-2 leading-[1.6]">{d}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ------------------------------------------------ GITHUB */}
        {tab === "github" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
            <SectionHead
              index="S.3"
              title="GitHub structure & go-live"
              desc="How to lay the repository out, what never to commit, and the three realistic ways to put the system into production."
              right={<span className="micro text-taupe">{GITHUB_STEPS.length} blocks</span>}
            />

            <div className="space-y-9">
              {GITHUB_STEPS.map((s, i) => (
                <motion.section
                  key={s.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ delay: i * 0.04, duration: 0.4, ease }}
                  className="border-t-2 border-ink pt-4"
                >
                  <div className="flex items-baseline gap-3 mb-4">
                    <span className="font-display text-[26px] leading-none text-vermilion">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="font-display text-[19px] tracking-tight">{s.title}</h3>
                  </div>
                  <div
                    className={
                      s.title.startsWith("Repository")
                        ? "bg-ink text-paper/85 font-mono text-[12.5px] leading-[1.8] p-5 overflow-x-auto"
                        : "space-y-2.5"
                    }
                  >
                    {s.body.map((b) => (
                      <div
                        key={b}
                        className={
                          s.title.startsWith("Repository")
                            ? "whitespace-pre"
                            : "flex gap-3 text-[13.5px] leading-[1.6] text-ink-soft"
                        }
                      >
                        {!s.title.startsWith("Repository") && <span className="h-1.5 w-1.5 shrink-0 bg-vermilion mt-1.5" />}
                        <span className={/^(git|npm|dotnet|sqlcmd) /.test(b) ? "font-mono text-[12.5px]" : ""}>{b}</span>
                      </div>
                    ))}
                  </div>
                </motion.section>
              ))}
            </div>

            <div className="mt-10 grid sm:grid-cols-2 gap-5">
              <div className="border border-ink/20 p-5 bg-paper-2">
                <div className="flex items-center gap-2">
                  <Mark size={20} />
                  <span className="micro text-taupe">One source of truth</span>
                </div>
                <p className="text-[13.5px] leading-[1.65] mt-3 text-ink-soft">
                  The SQL Server script in <span className="font-mono text-[12.5px]">Database/MiniMarket.sql</span> and the
                  Drizzle schema in <span className="font-mono text-[12.5px]">src/db/schema.ts</span> describe the same
                  five tables — Users, Products, Orders, OrderDetails, Payments — so the desktop build and this web
                  edition stay interchangeable.
                </p>
              </div>
              <div className="border border-ink/20 p-5 bg-kraft/50">
                <span className="micro text-taupe">Demo credentials · both editions</span>
                <div className="mt-3 space-y-1.5 font-mono text-[12.5px]">
                  <div className="flex justify-between border-b border-dotted border-ink/25 pb-1.5">
                    <span>owner</span> <span className="text-taupe">owner123</span> <span className="text-vermilion">Shop Owner</span>
                  </div>
                  <div className="flex justify-between border-b border-dotted border-ink/25 pb-1.5">
                    <span>amelia</span> <span className="text-taupe">demo1234</span> <span className="text-vermilion">Customer</span>
                  </div>
                  <div className="flex justify-between">
                    <span>swiftcart</span> <span className="text-taupe">demo1234</span> <span className="text-vermilion">Delivery</span>
                  </div>
                </div>
                <Link href="/workspace" className="btn btn-primary mt-5 inline-flex">
                  Try the live workspace
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </main>

      <footer className="border-t border-ink/20 mt-8">
        <div className="awning h-3" />
        <div className="px-5 sm:px-10 lg:px-14 py-7 flex flex-wrap items-center justify-between gap-4">
          <span className="micro text-taupe">Mini Market Management System · v1.0 · role-based access control</span>
          <div className="flex gap-5">
            <Link href="/" className="micro text-taupe hover:text-vermilion transition-colors">
              Portal
            </Link>
            <Link href="/workspace" className="micro text-taupe hover:text-vermilion transition-colors">
              Workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
