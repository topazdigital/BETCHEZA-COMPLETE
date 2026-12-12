"use client"

import { useEffect, useRef, useState } from "react"
import { Bell, Check, Download, Share, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { ensurePushSubscribed, getPushPermission, isPushSupported } from "@/lib/push-client"

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const SNOOZE_KEY = "bcz_app_card_snoozed_v1"
const INSTALLED_KEY = "bcz_app_installed_v1"
const SHOW_AFTER_MS = 9000
const SNOOZE_DAYS = 7

function isInstalled() {
  if (typeof window === "undefined") return false
  try {
    if (localStorage.getItem(INSTALLED_KEY)) return true
  } catch { /* ignore */ }
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // @ts-expect-error - iOS only
    window.navigator.standalone === true
  )
}

function isSnoozed() {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY)
    if (!raw) return false
    const at = Number(raw)
    return Number.isFinite(at) && Date.now() - at < SNOOZE_DAYS * 86400_000
  } catch {
    return false
  }
}

/**
 * One small card for the two things that make the site feel like an app:
 * install it, and turn on alerts. They used to be two floating banners that
 * covered each other and the page. Now it is one card, shown once, and it can
 * be closed for a week.
 */
export function InstallPrompt() {
  const [installed, setInstalled] = useState(true)
  const [isIOS, setIsIOS] = useState(false)
  const [show, setShow] = useState(false)
  const [pushState, setPushState] = useState<"unsupported" | "default" | "granted" | "denied">("unsupported")
  const [installReady, setInstallReady] = useState(false)
  const [alertsDone, setAlertsDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const deferredRef = useRef<BeforeInstallPromptEvent | null>(null)

  // Detect install mode + push support once.
  useEffect(() => {
    const done = isInstalled()
    setInstalled(done)
    setPushState(isPushSupported() ? (getPushPermission() as typeof pushState) : "unsupported")
    const ua = navigator.userAgent.toLowerCase()
    setIsIOS(/iphone|ipad|ipod/.test(ua) && !/crios|fxios|edgios/.test(ua))

    const onPrompt = (event: Event) => {
      event.preventDefault()
      deferredRef.current = event as BeforeInstallPromptEvent
      setInstallReady(true)
    }
    const onInstalled = () => {
      try { localStorage.setItem(INSTALLED_KEY, "1") } catch { /* ignore */ }
      setInstalled(true)
      setInstallReady(false)
      setShow(false)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)

    if (isSnoozed()) {
      return () => {
        window.removeEventListener("beforeinstallprompt", onPrompt)
        window.removeEventListener("appinstalled", onInstalled)
      }
    }

    const timer = window.setTimeout(() => setShow(true), SHOW_AFTER_MS)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  const snooze = () => {
    try { localStorage.setItem(SNOOZE_KEY, String(Date.now())) } catch { /* ignore */ }
    setShow(false)
  }

  const install = async () => {
    const event = deferredRef.current
    if (!event) {
      // The browser did not offer its own install prompt (common on desktop
      // Safari or when the app is already in the menu). Tell the user the
      // manual path instead of doing nothing.
      setError('Open your browser menu and choose "Install app" or "Add to Home Screen".')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await event.prompt()
      const { outcome } = await event.userChoice
      if (outcome === "accepted") {
        try { localStorage.setItem(INSTALLED_KEY, "1") } catch { /* ignore */ }
        setInstalled(true)
        setInstallReady(false)
        setShow(false)
      }
    } catch {
      setError("Install did not start. Try again from your browser menu.")
    } finally {
      setBusy(false)
      deferredRef.current = null
    }
  }

  const enableAlerts = async () => {
    setBusy(true)
    setError(null)
    const res = await ensurePushSubscribed({ topics: ["general", "tips", "matches"] })
    setBusy(false)
    if (res.ok) {
      setPushState("granted")
      setAlertsDone(true)
      window.setTimeout(() => {
        if (installed || !installReady) setShow(false)
      }, 2000)
    } else {
      setPushState(getPushPermission() as typeof pushState)
      setError(res.error || "Could not turn on alerts.")
    }
  }

  const canInstall = !installed
  const canAskAlerts = pushState === "default"
  if (!show || (!canInstall && !canAskAlerts && !alertsDone)) return null

  return (
    <div
      className="fixed inset-x-3 bottom-[11.5rem] z-40 mx-auto max-w-sm animate-in slide-in-from-bottom-3 duration-300 md:inset-x-auto md:bottom-6 md:left-6 md:mx-0"
      role="dialog"
      aria-label="Get the Betcheza app"
    >
      <div
        className="overflow-hidden rounded-2xl border border-[#c7d9f8] shadow-[0_12px_34px_rgba(11,30,70,0.22)]"
        style={{ backgroundColor: "#ffffff", color: "#0b1e46" }}
      >
        <div className="flex items-start gap-2.5 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#c7d9f8] bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/favicon.png" alt="Betcheza app icon" className="h-7 w-7 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-extrabold leading-tight">Get the Betcheza app</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
              {installed
                ? "Turn on alerts to get tips and goals on your phone."
                : "Add it to your home screen. No Play Store needed."}
            </p>
          </div>
          <button
            onClick={snooze}
            aria-label="Close for now"
            className="-mr-1 -mt-1 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS && !installed && (
          <div className="mx-3 mb-2 rounded-lg bg-[#f6f9ff] px-2.5 py-2 text-[10.5px] leading-snug text-slate-600">
            On iPhone: tap <Share className="inline h-3 w-3" /> Share, then{" "}
            <strong className="font-semibold text-[#0b1e46]">Add to Home Screen</strong>.
          </div>
        )}

        {error && <p className="mx-3 mb-2 text-[10.5px] font-semibold text-rose-600">{error}</p>}

        <div className="flex gap-1.5 border-t border-slate-100 px-3 py-2">
          {canInstall && !isIOS && (
            <button
              onClick={install}
              disabled={busy}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1d4ed8] text-[11.5px] font-bold text-white transition-colors hover:bg-[#1e40af] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              Install app
            </button>
          )}
          {canAskAlerts && (
            <button
              onClick={enableAlerts}
              disabled={busy}
              className={cn(
                "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-bold transition-colors disabled:opacity-60",
                canInstall
                  ? "border-[#c7d9f8] bg-white text-[#1d4ed8] hover:bg-[#eff5ff]"
                  : "border-[#1d4ed8] bg-[#1d4ed8] text-white hover:bg-[#1e40af]",
              )}
            >
              <Bell className="h-3.5 w-3.5" />
              {busy ? "Turning on…" : "Turn on alerts"}
            </button>
          )}
          {(alertsDone || pushState === "granted") && (
            <span className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-50 text-[11.5px] font-bold text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              Alerts are on
            </span>
          )}
          {!canInstall && !canAskAlerts && !alertsDone && pushState === "denied" && (
            <span className="flex h-8 flex-1 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-500">
              Alerts are blocked in your browser settings
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
