"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, ChevronLeft, Copy, AlertTriangle } from "lucide-react";
import { Mark, ease } from "@/components/ui";

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative group my-3">
      <pre className="bn-mono bg-ink text-paper/88 text-[12.5px] p-4 overflow-x-auto border border-ink">{children}</pre>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(children).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            },
            () => undefined,
          );
        }}
        className="absolute top-2 right-2 micro-sm px-2 py-1.5 border border-paper/25 text-paper/75 bg-ink/80 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center gap-1.5"
      >
        {copied ? <Check size={11} /> : <Copy size={11} />}
        {copied ? "কপি হয়েছে" : "কপি"}
      </button>
    </div>
  );
}

function Step({ no, title, children }: { no: string; title: string; children: React.ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45, ease }}
      className="border-t-2 border-ink pt-5"
    >
      <div className="flex items-baseline gap-4">
        <span className="bn-h text-[32px] leading-none text-vermilion">{no}</span>
        <h2 className="bn-h text-[clamp(18px,2.1vw,24px)] text-ink">{title}</h2>
      </div>
      <div className="bn mt-4 text-[14.5px] text-ink-soft">{children}</div>
    </motion.section>
  );
}

const TREE = `MiniMarket/                     <- রুট ফোল্ডার (এখানেই Git রিপো বানাবেন)
│
├── package.json                <- লাইব্রেরির তালিকা (এডিট করবেন না)
├── next.config.ts              <- Next.js কনফিগ
├── tsconfig.json               <- TypeScript কনফিগ
├── postcss.config.mjs          <- Tailwind CSS কনফিগ
├── drizzle.config.ts           <- ডেটাবেস কনফিগ
├── .env                        <- DATABASE_URL  ⚠ Git-এ যাবে না
├── .gitignore                  <- .env / node_modules বাদ দেয়
├── README.md
│
├── public/images/
│       hero-counter.jpg        <- হোমপেজের ছবি
│       cat-groceries.jpg  cat-dairy.jpg
│       cat-snacks.jpg     cat-beverages.jpg
│
└── src/
    ├── app/
    │   ├── layout.tsx          <- ফন্ট + গ্লোবাল স্টাইল
    │   ├── globals.css         <- রং, ফন্ট, কাগজের টেক্সচার
    │   ├── page.tsx            <- লগইন পোর্টাল (হোমপেজ)
    │   ├── workspace/page.tsx  <- তিন রোলের ড্যাশবোর্ড
    │   ├── setup/page.tsx      <- ইংরেজি গাইড + C# সোর্স
    │   ├── setup/bn/page.tsx   <- এই বাংলা গাইড
    │   └── api/
    │       ├── health/route.ts <- সার্ভার ঠিক আছে কিনা
    │       ├── auth/route.ts   <- লগইন / রেজিস্ট্রেশন
    │       ├── catalog/route.ts<- প্রোডাক্ট যোগ/সম্পাদনা
    │       ├── orders/route.ts <- অর্ডার, স্টক কাটা
    │       └── stats/route.ts  <- KPI ও রিপোর্ট
    ├── components/
    │       LoginPortal.tsx  ui.tsx
    │       OwnerView.tsx    <- দোকানির ড্যাশবোর্ড
    │       CustomerView.tsx <- কাস্টমারের ড্যাশবোর্ড
    │       DeliveryView.tsx <- ডেলিভারির ড্যাশবোর্ড
    ├── db/
    │       index.ts         <- PostgreSQL কানেকশন
    │       schema.ts        <- ৫টা টেবিলের গঠন
    └── lib/
            types.ts  format.ts  auth.ts
            seed.ts   <- ডেমো ডেটা
            csharp.ts <- C# ডেস্কটপ সোর্স`;

export default function BengaliGuide() {
  return (
    <div className="min-h-screen bn">
      <header className="sticky top-0 z-50">
        <div className="h-11 bg-ink text-paper flex items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-paper hover:text-vermilion-light transition-colors">
            <ChevronLeft size={14} />
            <span className="font-display text-[15px] tracking-tight">MINI&nbsp;MARKET</span>
          </Link>
          <nav className="flex items-center gap-4 bn-mono text-[11px]">
            <Link href="/setup" className="text-paper/70 hover:text-vermilion-light transition-colors">
              English গাইড
            </Link>
            <Link href="/workspace" className="text-paper/70 hover:text-vermilion-light transition-colors">
              ওয়ার্কস্পেস
            </Link>
          </nav>
        </div>
        <div className="awning h-3" />
      </header>

      <section className="px-5 sm:px-10 lg:px-14 py-11 lg:py-16 border-b border-ink/20 grain relative">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className="bg-vermilion text-white bn-mono text-[11px] px-3 py-1.5 -rotate-[1.5deg] inline-block">
            ধাপে ধাপে গাইড
          </span>
          <span className="bn-mono text-[11px] text-taupe">Node.js · PostgreSQL · VS Code · Git</span>
        </div>

        <h1 className="bn-h text-[clamp(26px,4.6vw,54px)] leading-[1.22] text-ink max-w-[22ch]">
          নিজের কম্পিউটারে চালান,
          <br />
          তারপর <span className="text-vermilion">GitHub-এ লাইভ</span> করুন
        </h1>

        <p className="mt-5 max-w-[64ch] text-[15px] text-ink-soft">
          নিচে পুরো প্রজেক্ট চালানোর নিয়ম আছে — কোন সফটওয়্যার লাগবে, ফাইলগুলো কোন সিরিয়ালে রাখবেন, কোন কমান্ডগুলো
          চালাবেন, আর Git-এ আপলোড করে কীভাবে লাইভ করবেন। কমান্ডগুলো একের পর এক চালান — কোনোটা বাদ দেবেন না।
        </p>

        <div className="mt-8 grid sm:grid-cols-3 gap-4 max-w-4xl">
          {[
            ["০১", "সফটওয়্যার ইনস্টল", "Node.js, PostgreSQL, VS Code, Git"],
            ["০২", "প্রজেক্ট সেটআপ", "npm install · .env · drizzle push"],
            ["০৩", "Git-এ লাইভ", "git init · commit · push · deploy"],
          ].map(([n, t, s]) => (
            <div key={n} className="border border-ink/20 bg-paper-2 p-4">
              <div className="bn-h text-[15px] text-vermilion">{n}</div>
              <div className="bn-h text-[15px] mt-1 text-ink">{t}</div>
              <div className="bn-mono text-[11px] text-taupe mt-1.5">{s}</div>
            </div>
          ))}
        </div>
      </section>

      <main className="px-5 sm:px-10 lg:px-14 py-10 space-y-10 max-w-[1100px]">
        <Step no="০১" title="আগে যে ৪টা সফটওয়্যার ইনস্টল করতে হবে">
          <ol className="space-y-2.5">
            <li>
              <strong>Node.js (LTS, ভার্সন ২০ বা তার উপরে)</strong> — nodejs.org থেকে ডাউনলোড করে ইনস্টল করুন। তারপর
              টার্মিনালে লিখে দেখুন:
              <Code>{`node -v      # v20.x বা v22.x দেখাবে\nnpm -v       # 10.x দেখাবে`}</Code>
            </li>
            <li>
              <strong>PostgreSQL (১৪ বা তার উপরে)</strong> — postgresql.org থেকে ইনস্টল করুন। ইনস্টলের সময় যে
              পাসওয়ার্ড দেবেন সেটা মনে রাখুন। তারপর একটা ডেটাবেস তৈরি করুন:
              <Code>{`psql -U postgres -c "CREATE DATABASE app_db;"`}</Code>
            </li>
            <li>
              <strong>VS Code</strong> — code.visualstudio.com থেকে। এক্সটেনশন হিসেবে{" "}
              <strong>Tailwind CSS IntelliSense</strong> আর <strong>ES7+</strong> দিলে কোড লেখা সহজ হবে।
            </li>
            <li>
              <strong>Git</strong> — git-scm.com থেকে। ইনস্টলের পর দেখুন:
              <Code>{`git --version`}</Code>
            </li>
          </ol>

          <div className="flex gap-3 border border-amber/45 bg-amber/10 p-4 mt-5">
            <AlertTriangle size={17} className="text-amber shrink-0 mt-1" />
            <p className="text-[13.5px] text-ink-soft">
              Windows-এ <span className="bn-mono text-[12.5px]">psql</span> কমান্ড না চললে, PostgreSQL-এর সাথে আসা{" "}
              <strong>pgAdmin</strong> খুলে Query Tool-এ{" "}
              <span className="bn-mono text-[12.5px]">CREATE DATABASE app_db;</span> লিখে Run করুন। ফলাফল একই।
            </p>
          </div>
        </Step>

        <Step no="০২" title="ফাইলগুলো ঠিক এই সিরিয়ালে রাখুন">
          <p className="mb-3">
            একটা ফোল্ডার বানান — নাম দিন <span className="bn-mono text-[12.5px]">MiniMarket</span>। ভেতরে ঠিক নিচের
            গাছের মতো ফাইল-ফোল্ডার সাজান। প্রতিটা ফাইলের কাজ পাশেই লেখা আছে।
          </p>
          <Code>{TREE}</Code>
          <p>
            <strong>মনে রাখুন:</strong>{" "}
            <span className="bn-mono text-[12.5px]">src/</span> ফোল্ডারের ভেতরের নামগুলো —{" "}
            <span className="bn-mono text-[12.5px]">app</span>,{" "}
            <span className="bn-mono text-[12.5px]">components</span>,{" "}
            <span className="bn-mono text-[12.5px]">db</span>,{" "}
            <span className="bn-mono text-[12.5px]">lib</span> — হুবহু এরকম রাখতে হবে। নাম বদলালে কোড ফাইল খুঁজে
            পাবে না।
          </p>
          <p className="mt-2">
            সবচেয়ে জরুরি ৪টা ফাইল:{" "}
            <span className="bn-mono text-[12.5px]">src/db/schema.ts</span> (টেবিলের গঠন),{" "}
            <span className="bn-mono text-[12.5px]">src/db/index.ts</span> (কানেকশন),{" "}
            <span className="bn-mono text-[12.5px]">.env</span> (পাসওয়ার্ড) আর{" "}
            <span className="bn-mono text-[12.5px]">package.json</span>।
          </p>
        </Step>

        <Step no="০৩" title="ডেটাবেস কানেকশন সেট করুন (.env ফাইল)">
          <p className="mb-2">
            রুট ফোল্ডারে একটা ফাইল বানান — নাম ঠিক{" "}
            <span className="bn-mono text-[12.5px]">.env</span> (সামনে একটা ডট থাকবে, কোনো এক্সটেনশন নেই)। ভেতরে
            লিখুন:
          </p>
          <Code>{`DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db`}</Code>
          <p>
            <span className="bn-mono text-[12.5px]">YOUR_PASSWORD</span>-এর জায়গায় PostgreSQL ইনস্টলের সময় যে
            পাসওয়ার্ড দিয়েছিলেন সেটা বসান। পোর্ট সাধারণত{" "}
            <span className="bn-mono text-[12.5px]">5432</span> হয়।
          </p>
          <div className="flex gap-3 border border-vermilion/45 bg-vermilion/8 p-4 mt-4">
            <AlertTriangle size={17} className="text-vermilion shrink-0 mt-1" />
            <p className="text-[13.5px] text-ink-soft">
              <strong>.env ফাইল কখনোই Git-এ আপলোড করবেন না</strong> — ওখানে আপনার পাসওয়ার্ড থাকে।{" "}
              <span className="bn-mono text-[12.5px]">.gitignore</span> ফাইলে{" "}
              <span className="bn-mono text-[12.5px]">.env</span> লেখা আছে কিনা দেখে নিন।
            </p>
          </div>
        </Step>

        <Step no="০৪" title="প্রজেক্ট চালু করুন — ধাপে ধাপে কমান্ড">
          <p className="mb-2">
            VS Code-এ প্রজেক্ট ফোল্ডারটা খুলুন (File → Open Folder)। তারপর{" "}
            <strong>Terminal → New Terminal</strong> চালু করে নিচের কমান্ডগুলো <strong>একের পর এক</strong> দিন:
          </p>
          <Code>{`# ১) সব লাইব্রেরি ইনস্টল হোক (একবারই লাগবে)\nnpm install`}</Code>
          <Code>{`# ২) ডেটাবেসে টেবিলগুলো তৈরি হোক\nnpx drizzle-kit push`}</Code>
          <Code>{`# ৩) সার্ভার চালু করুন\nnpm run dev`}</Code>
          <p>
            সব ঠিক থাকলে টার্মিনালে{" "}
            <span className="bn-mono text-[12.5px]">http://localhost:3000</span> দেখাবে। ব্রাউজারে সেই ঠিকানা খুলুন
            — লগইন পেজ চলে আসবে।
          </p>

          <div className="border border-ink/20 bg-kraft/50 p-4 mt-4">
            <div className="flex items-center gap-2 mb-2">
              <Mark size={18} />
              <span className="bn-h text-[14px]">ডেমো লগইন — রোল সিলেক্ট করে ঢুকবেন</span>
            </div>
            <ul className="space-y-1.5 text-[13.5px]">
              <li>
                দোকানদার — <span className="bn-mono text-[12.5px]">owner / owner123</span>
              </li>
              <li>
                কাস্টমার — <span className="bn-mono text-[12.5px]">amelia / demo1234</span>
              </li>
              <li>
                ডেলিভারি কোম্পানি — <span className="bn-mono text-[12.5px]">swiftcart / demo1234</span>
              </li>
            </ul>
          </div>

          <p className="mt-4">
            <strong>বন্ধ করতে</strong>{" "}
            <span className="bn-mono text-[12.5px]">Ctrl + C</span> চাপুন। আবার চালাতে চাইলে শুধু{" "}
            <span className="bn-mono text-[12.5px]">npm run dev</span> দিলেই হবে।
          </p>
        </Step>

        <Step no="০৫" title="Git-এ আপলোড করুন — GitHub-এ লাইভ">
          <p className="mb-2">
            আগে github.com-এ অ্যাকাউন্ট বানান। তারপর <strong>+ → New repository</strong> চেপে রিপো বানান — নাম দিন{" "}
            <span className="bn-mono text-[12.5px]">MiniMarket</span>, <strong>Public</strong> রাখুন। তারপর
            টার্মিনালে একের পর এক:
          </p>
          <Code>{`git init`}</Code>
          <Code>{`git add .\ngit status`}</Code>
          <Code>{`git commit -m "Mini Market Management System - first build"`}</Code>
          <Code>{`git branch -M main`}</Code>
          <Code>{`git remote add origin https://github.com/YOUR_USERNAME/MiniMarket.git`}</Code>
          <Code>{`git push -u origin main`}</Code>
          <p className="mt-2">
            প্রথমবার চাপলে ব্রাউজারে GitHub-এ লগইন করতে বলবে — সেটা করে নিলেই পুরো প্রজেক্ট আপনার রিপোতে চলে যাবে।
            পরে কোড বদলালে আবার:
          </p>
          <Code>{`git add .\ngit commit -m "update: যা বদলেছেন সেটা লিখুন"\ngit push`}</Code>
          <p className="mt-2">
            <strong>দ্রুত উপায়:</strong> github.com-এ রিপো বানানোর পর <strong>“uploading an existing
            repository”</strong> লিংকে গিয়ে পুরো ফোল্ডার টেনে ছেড়ে দিলেও হবে — তবে তাতে{" "}
            <span className="bn-mono text-[12.5px]">.env</span> ভুল করে চলে যাওয়ার ঝুঁকি থাকে, তাই কমান্ড পদ্ধতিই
            ভালো।
          </p>
        </Step>

        <Step no="০৬" title="সবার কাছে লাইভ করুন (ইন্টারনেটে)">
          <p className="mb-2">
            GitHub-এ কোড থাকলেও সেটা লাইভ সাইট না। সবার কাছে দেখাতে হলে হোস্ট করতে হবে। দুইটা সহজ উপায়:
          </p>
          <div className="border border-ink/20 bg-paper-2 p-4 mt-3">
            <div className="bn-h text-[15px] text-vermilion mb-1.5">উপায় ১ — Vercel (সবচেয়ে সহজ, ফ্রি)</div>
            <Code>{`npm install -g vercel\nvercel login\nvercel          # প্রশ্নে সবসময় Enter\nvercel --prod   # লাইভ লিঙ্ক পেয়ে যাবেন`}</Code>
            <p className="mt-2 text-[13px]">
              Vercel ড্যাশবোর্ডে <strong>Settings → Environment Variables</strong>-এ{" "}
              <span className="bn-mono text-[12px]">DATABASE_URL</span> যোগ করতে ভুলবেন না, নাহলে সাইট খুলবে কিন্তু
              ডেটাবেস পড়তে পারবে না।
            </p>
          </div>
          <div className="border border-ink/20 bg-paper-2 p-4 mt-4">
            <div className="bn-h text-[15px] text-vermilion mb-1.5">উপায় ২ — নিজের সার্ভার / VPS</div>
            <Code>{`git clone https://github.com/YOUR_USERNAME/MiniMarket.git\ncd MiniMarket\nnpm install\nnpm run build\nnpm start      # পোর্ট 3000-এ চলবে`}</Code>
            <p className="mt-2 text-[13px]">
              এরপর Nginx দিয়ে ডোমেইন যুক্ত করলে সবাই{" "}
              <span className="bn-mono text-[12px]">https://apnar-site.com</span> দিয়ে ঢুকতে পারবে। সার্ভারেও আলাদা
              করে <span className="bn-mono text-[12px]">.env</span> ফাইল বানাতে হবে।
            </p>
          </div>
        </Step>

        <Step no="০৭" title="সমস্যা হলে কী করবেন">
          <ul className="space-y-3">
            <li>
              <strong className="text-vermilion">“DATABASE_URL is required” দেখাচ্ছে</strong> —{" "}
              <span className="bn-mono text-[12.5px]">.env</span> ফাইলটা রুট ফোল্ডারে আছে কিনা, নাম ঠিক{" "}
              <span className="bn-mono text-[12.5px]">.env</span> আছে কিনা দেখুন। VS Code বন্ধ করে আবার খুলুন।
            </li>
            <li>
              <strong className="text-vermilion">“ECONNREFUSED … 5432”</strong> — PostgreSQL চালু আছে কিনা দেখুন।
              Windows-এ Services-এ গিয়ে <strong>postgresql-x64-16</strong> Start করুন।
            </li>
            <li>
              <strong className="text-vermilion">“relation does not exist”</strong> —{" "}
              <span className="bn-mono text-[12.5px]">npx drizzle-kit push</span> চালানো হয়নি। সেটা চালালেই টেবিল
              তৈরি হবে।
            </li>
            <li>
              <strong className="text-vermilion">ছবি দেখাচ্ছে না</strong> —{" "}
              <span className="bn-mono text-[12.5px]">public/images/</span> ফোল্ডারে পাঁচটা jpg আছে কিনা দেখুন।
            </li>
            <li>
              <strong className="text-vermilion">পোর্ট ৩০০০ ব্যস্ত</strong> —{" "}
              <span className="bn-mono text-[12.5px]">npm run dev -- -p 3001</span> দিয়ে অন্য পোর্টে চালান।
            </li>
          </ul>

          <div className="border border-ink/20 bg-kraft/50 p-4 mt-6">
            <div className="flex items-center gap-2 mb-2">
              <Mark size={18} />
              <span className="bn-h text-[14px]">মনে রাখার ৫টা কথা</span>
            </div>
            <ol className="space-y-1.5 text-[13.5px]">
              <li>১. ফাইলের নাম ও ফোল্ডারের গঠন বদলাবেন না।</li>
              <li>২. .env ফাইল কখনো Git-এ যাবে না।</li>
              <li>৩. package.json হাত দিয়ে এডিট করবেন না — লাইব্রেরি লাগলে npm install নাম-লাইব্রেরি।</li>
              <li>৪. প্রতিবার কোড বদলানোর পর git add . → commit → push।</li>
              <li>৫. ডেটাবেসের টেবিল বদলালে আবার npx drizzle-kit push চালান।</li>
            </ol>
          </div>
        </Step>
      </main>

      <footer className="border-t border-ink/20 mt-8">
        <div className="awning h-3" />
        <div className="px-5 sm:px-10 lg:px-14 py-7 flex flex-wrap items-center justify-between gap-4">
          <span className="bn-mono text-[11px] text-taupe">
            মিনি মার্কেট ম্যানেজমেন্ট সিস্টেম · বাংলা সেটআপ গাইড
          </span>
          <div className="flex gap-5 bn-mono text-[11px]">
            <Link href="/" className="text-taupe hover:text-vermilion transition-colors">
              লগইন পোর্টাল
            </Link>
            <Link href="/setup" className="text-taupe hover:text-vermilion transition-colors">
              English গাইড
            </Link>
            <Link href="/workspace" className="text-taupe hover:text-vermilion transition-colors">
              ওয়ার্কস্পেস
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
