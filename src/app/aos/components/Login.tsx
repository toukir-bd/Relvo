"use client";

import type { FormEvent } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

export function Login({ configured, username, password, error, busy, setUsername, setPassword, onSubmit }: { configured: boolean; username: string; password: string; error: string; busy: boolean; setUsername: (value: string) => void; setPassword: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#07100d] px-5 py-12 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, rgb(187 255 0 / 10%) .7px, transparent 1px)",
          backgroundSize: "3px 3px"
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute z-1 right-1/2 top-0 size-[34rem] rounded-full bg-primary/[0.055] blur-[110px]"></div>
      <div aria-hidden="true" className="pointer-events-none absolute z-1 left-1/2 top-1/2 size-[34rem] rounded-full bg-primary/[0.055] blur-[110px]"></div>
      <section className="relative z-10 w-full max-w-[440px] rounded-[38px] bg-primary/2 p-6 shadow-2xl backdrop-blur-xl sm:p-13">
        <div className="mb-3 mx-auto flex justify-center items-center gap-3">
          <Image src="/img/elements/mainLogo.webp" alt="Relvo" width={250} height={70} loading="eager" fetchPriority="high"
            style={{ width: "auto", height: "auto", maxWidth: "min(70vw, 250px)" }} />
        </div>
        <h4 className="text-4xl font-light tracking-tight text-center">Sign In</h4>
        <p className="mt-2 text-[16px] font-[500] text-white/75 text-center tracking-[.5px]">A private workspace for Relvo owner</p>
        {!configured ?
          <div className="mt-7 rounded-2xl border border-amber-300/20 bg-amber-300/[.06] p-4 text-base font-semibold leading-relaxed text-amber-100/80">
            Configure
            <code>AOS_ADMIN_USERNAME</code>,
            <code>AOS_ADMIN_PASSWORD</code>,
            and a 32+ character
            <code>AOS_SESSION_SECRET</code>
            in the deployment environment to enable sign-in. See
            <code>src/app/aos/README.md</code>.
          </div> :
          <form onSubmit={onSubmit} className="mt-5 space-y-2">
            <label className="block text-[16px] font-[500] text-white tracking-[.5px]"><span className="ms-4">Username</span>
              <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-white outline-none focus:border-[#bbff00]/60" />
            </label>
            <label className="block text-[16px] font-[500] text-white tracking-[.5px]"><span className="ms-4">Password</span>
              <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-white outline-none focus:border-[#bbff00]/60" />
            </label>
            {error && <p role="alert" className="text-[18px] font-semibold text-red-300">{error}</p>}
            <button disabled={busy} className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary/90 px-4 font-[600] text-secondary disabled:opacity-60">
              {busy ? "Signing In…" : "Enter Workspace"}
              <ArrowUpRight size={18} />
            </button>
          </form>
        }
      </section>
    </main>
  )
}

