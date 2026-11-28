"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface SessionUser {
  id: number;
  name: string;
  email: string;
  mobile: string;
  role: string;
}

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [nextUrl, setNextUrl] = useState("");

  const { showToast } = useToast();

  // Active Session state
  const [currentSession, setCurrentSession] = useState<{
    authenticated: boolean;
    user: SessionUser | null;
  } | null>(null);

  // Tabs: "otp" (default) | "password" | "register"
  const [tab, setTab] = useState<"otp" | "password" | "register">("otp");
  const [loading, setLoading] = useState(false);

  // EMAIL OTP Login state (NO instant OTP display, NO auto-fill)
  const [otpEmail, setOtpEmail] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [timer, setTimer] = useState(0);

  // Password Login credentials
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  // Register credentials
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regMobile, setRegMobile] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<{ type: "signup" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (searchParams) {
      const n = searchParams.get("next");
      if (n) setNextUrl(n);

      const gUnreg = searchParams.get("google_unregistered");
      const gErr = searchParams.get("google_error");
      const gEmail = searchParams.get("email") || "";
      const gName = searchParams.get("name") || "";

      if (gUnreg === "1") {
        setTab("register");
        setShowForgot(false);
        if (gEmail) setRegEmail(gEmail);
        if (gName) setRegName(gName);
        setGoogleNotice({
          type: "signup",
          text: gEmail
            ? `No account found for ${gEmail}. Please Sign Up below to create your RAWMAT MART account.`
            : "This Google account is not registered yet. Please Sign Up below.",
        });
      } else if (gErr) {
        const msgMap: Record<string, string> = {
          not_configured: "Google Sign-In is not configured yet. Please add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET.",
          suspended: "Your account is currently suspended. Please contact support.",
          cancelled: "Google Sign-In was cancelled.",
        };
        setGoogleNotice({
          type: "error",
          text: msgMap[gErr] || "Google Sign-In failed. Please try again or use Email OTP / Password.",
        });
      }
    }
    // Check if user is already logged in
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((data) => {
        if (data.authenticated && data.user) {
          setCurrentSession({ authenticated: true, user: data.user });
        } else {
          setCurrentSession({ authenticated: false, user: null });
        }
      })
      .catch(() => setCurrentSession({ authenticated: false, user: null }));
  }, [searchParams]);

  // Countdown timer effect for OTP resend (60s cooldown)
  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  function getDestination(role?: string) {
    if (nextUrl) return nextUrl;
    if (role === "admin") return "/admin/dashboard";
    if (role === "vendor") return "/vendor/dashboard";
    return "/dashboard";
  }

  // 1. Send OTP to Real Email via Nodemailer SMTP
  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = otpEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast("Please enter a valid email address.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to send verification email.", "error");
        return;
      }
      setOtpSent(true);
      setTimer(60);
      setOtpCode(""); // User must manually retrieve from email!
      setMaskedEmail(data.maskedEmail || cleanEmail);
      showToast(
        data.message || "Verification code sent successfully to your email. Please check your inbox.",
        "success"
      );
    } catch {
      showToast("Unable to send verification code. Please check your connection.", "error");
    } finally {
      setLoading(false);
    }
  }

  // 2. Verify OTP Entered by User
  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = otpEmail.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    if (cleanOtp.length !== 6) {
      showToast("Please enter the 6-digit verification code.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Incorrect verification code. Please check your email.", "error");
        return;
      }
      showToast(`Welcome back, ${data.user?.name || "User"}!`, "success");
      const dest = getDestination(data.user?.role);
      router.push(dest);
      router.refresh();
    } catch {
      showToast("Verification failed. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  // 3. Email/Mobile + Password Login
  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      showToast("Please enter both email/mobile and password.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Login failed. Please check your credentials.", "error");
        return;
      }
      showToast(`Welcome back, ${data.user?.name || "User"}!`, "success");
      const dest = getDestination(data.user?.role);
      router.push(dest);
      router.refresh();
    } catch {
      showToast("Unable to complete login. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  // 4. Send Forgot Password Reset Link
  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast("Please enter a valid registered email address.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to send password reset email.", "error");
        return;
      }
      setForgotSubmitted(true);
      showToast(
        data.message || "If an account exists, a password reset link & 6-digit OTP have been sent to your email.",
        "success"
      );
    } catch {
      showToast("Network error. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  // 5. Register New Account
  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim() || !regMobile.trim() || !regPassword) {
      showToast("Please fill in all required fields.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          mobile: regMobile.trim(),
          whatsapp: regWhatsapp.trim() || regMobile.trim(),
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Registration failed.", "error");
        return;
      }
      showToast("Account created successfully! Welcome to RAWMAT MART.", "success");
      router.push(nextUrl || "/dashboard");
      router.refresh();
    } catch {
      showToast("Registration error. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }

  // Logout handler if already signed in
  async function handleLogout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentSession({ authenticated: false, user: null });
    setLoading(false);
    showToast("Signed out successfully.", "info");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xl">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-block">
            <img src="/images/rawmet-logo.png" alt="RAWMAT MART" className="h-11 mx-auto mb-2 object-contain" />
          </Link>
          <h1 className="text-2xl font-black text-[#0a2458]">User Login</h1>
          <p className="text-xs text-slate-500 mt-1">
            Sign in to access your Buyer & Seller account on RAWMAT MART
          </p>
        </div>

        {/* ACTIVE SESSION STATUS BANNER (Compact & Non-Intrusive: Form is always accessible below) */}
        {currentSession?.authenticated && currentSession.user && (
          <div className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200/80 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-emerald-800 font-medium">Currently signed in as</p>
                <h4 className="text-sm font-extrabold text-[#0a2458] truncate">{currentSession.user.name}</h4>
                <p className="text-[10px] text-slate-500 font-semibold">{currentSession.user.email} • {String(currentSession.user.role).toUpperCase()}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <Link
                href={getDestination(currentSession.user.role)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0a2458] hover:bg-[#06183d] text-white py-2 px-3.5 text-xs font-bold shadow-xs transition-all active:scale-95"
              >
                <span>Dashboard</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 py-2 px-3 text-xs font-bold transition-all active:scale-95"
                title="Sign out of current account"
              >
                <LogOut className="h-3 w-3 text-red-500" />
                <span>Switch</span>
              </button>
            </div>
          </div>
        )}

        {googleNotice && (
          <div
            className={`mb-5 rounded-2xl border p-3.5 text-xs font-semibold ${
              googleNotice.type === "signup"
                ? "bg-orange-50 border-orange-200 text-orange-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {googleNotice.text}
          </div>
        )}

        {/* Tab Toggle: Email OTP vs Password vs New User */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 mb-6 text-[11px] sm:text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setTab("otp");
              setOtpSent(false);
              setShowForgot(false);
            }}
            className={`rounded-xl py-2 transition-all flex items-center justify-center gap-1 ${
              tab === "otp" && !showForgot ? "bg-[#0a2458] text-white shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="h-3 w-3" />
            <span>Email OTP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("password");
              setShowForgot(false);
            }}
            className={`rounded-xl py-2 transition-all flex items-center justify-center gap-1 ${
              tab === "password" || showForgot ? "bg-[#0a2458] text-white shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <KeyRound className="h-3 w-3" />
            <span>Password</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("register");
              setShowForgot(false);
            }}
            className={`rounded-xl py-2 transition-all flex items-center justify-center gap-1 ${
              tab === "register" ? "bg-[#f97316] text-white shadow" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserPlus className="h-3 w-3" />
            <span>New User</span>
          </button>
        </div>

        {/* TAB 1: REAL EMAIL OTP LOGIN */}
        {tab === "otp" && (
          <div className="space-y-4">
            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Registered Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="e.g. name@company.com"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm font-semibold tracking-wide focus:border-[#1652b8] focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Enter your email. A 6-digit verification code will be sent directly to your inbox.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading || !otpEmail.includes("@")}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0a2458] hover:bg-[#06183d] disabled:opacity-50 text-white py-3 text-sm font-bold shadow transition-all active:scale-[0.99]"
                >
                  <Mail className="h-4 w-4 text-[#f97316]" />
                  <span>{loading ? "Sending Email OTP..." : "Send OTP to Email"}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-3.5 flex items-center justify-between">
                  <div className="min-w-0 pr-2">
                    <span className="text-[11px] text-slate-500 block">Verification code sent to:</span>
                    <strong className="text-sm font-bold text-[#0a2458] truncate block">
                      {maskedEmail || otpEmail}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode("");
                    }}
                    className="text-xs font-bold text-[#1652b8] hover:underline shrink-0"
                  >
                    Change
                  </button>
                </div>

                <p className="text-xs text-slate-600">
                  Please check your email inbox or spam folder for the 6-digit code.
                </p>

                {/* Secure Manual OTP Input (No on-screen code display, No auto-fill) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Enter 6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="w-full rounded-xl border border-slate-300 text-center font-mono text-xl font-bold tracking-[0.4em] py-3 focus:border-[#1652b8] focus:outline-none"
                    autoFocus
                  />
                  <p className="text-[11px] text-slate-400 text-center mt-1">
                    Code expires in 5 minutes
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 text-white py-3 text-sm font-bold shadow transition-all active:scale-[0.99]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{loading ? "Verifying..." : "Verify OTP & Sign In"}</span>
                </button>

                <div className="text-center pt-1">
                  {timer > 0 ? (
                    <span className="text-xs text-slate-500 font-medium">Resend OTP in {timer}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={loading}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1652b8] hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Resend OTP</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 2: PASSWORD LOGIN + FORGOT PASSWORD */}
        {tab === "password" && (
          <div>
            {showForgot ? (
              /* Integrated Forgot Password Form */
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-[#0a2458]">Forgot Password</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(false);
                      setForgotSubmitted(false);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1652b8] hover:underline"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    <span>Back to Sign In</span>
                  </button>
                </div>

                {forgotSubmitted ? (
                  <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-center space-y-3">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                    <p className="text-xs text-slate-700 leading-relaxed">
                      If an account exists with <strong>{forgotEmail}</strong>, a password reset link and 6-digit OTP (valid for 30 minutes) have been sent. Check your inbox and spam folder.
                    </p>
                    <div className="flex flex-col gap-2 pt-1">
                      <Link
                        href={`/reset-password?email=${encodeURIComponent(forgotEmail.trim())}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-5 py-2 text-xs font-bold shadow"
                      >
                        <span>Enter 6-Digit Email OTP Instead</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgot(false);
                          setForgotSubmitted(false);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0a2458] text-white px-5 py-2 text-xs font-bold shadow"
                      >
                        <span>Return to Password Login</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Enter your registered email address and we will send you a secure password reset link valid for 30 minutes.
                    </p>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Registered Email Address *
                      </label>
                      <div className="relative">
                        <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="e.g. name@company.com"
                          className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !forgotEmail.includes("@")}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 text-white py-3 text-sm font-bold shadow transition-all active:scale-[0.99]"
                    >
                      <Mail className="h-4 w-4" />
                      <span>{loading ? "Sending Reset Link..." : "Send Password Reset Link"}</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              /* Standard Password Login */
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email or Mobile Number</label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="name@company.com or 10-digit mobile"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(identifier.includes("@") ? identifier : "");
                        setShowForgot(true);
                      }}
                      className="text-[11px] font-semibold text-[#1652b8] hover:underline"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-10 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#0a2458] hover:bg-[#06183d] text-white py-3 text-sm font-bold shadow transition-all active:scale-[0.99]"
                >
                  <KeyRound className="h-4 w-4 text-[#f97316]" />
                  <span>{loading ? "Signing In..." : "Sign In with Password"}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: REGISTER NEW USER */}
        {tab === "register" && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="e.g. ramesh@company.com"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mobile (10 digits) *</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="9820112233"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">WhatsApp (Optional)</label>
                <input
                  type="tel"
                  maxLength={10}
                  value={regWhatsapp}
                  onChange={(e) => setRegWhatsapp(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="For trade alerts"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Create Password *</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showRegPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-10 py-2.5 text-sm focus:border-[#1652b8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword(!showRegPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 text-sm font-bold shadow transition-all active:scale-[0.99]"
            >
              <UserPlus className="h-4 w-4" />
              <span>{loading ? "Creating Account..." : "Create Account"}</span>
            </button>
          </form>
        )}

        {tab !== "register" && !showForgot && (
          <div className="mt-5">
            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
            <a
              href={`/api/auth/google?role=user${nextUrl ? `&next=${encodeURIComponent(nextUrl)}` : ""}`}
              className="mt-2 w-full inline-flex items-center justify-center gap-2.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 py-3 px-4 text-sm font-bold shadow-xs transition-all"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              <span>Sign in with Google</span>
            </a>
          </div>
        )}

        {/* Admin Portal Callout */}
        <div className="mt-6 pt-5 border-t border-slate-100 text-center">
          <Link
            href="/admin/login"
            className="text-[11px] font-bold text-slate-500 hover:text-[#0a2458] transition-colors"
          >
            Platform Administrator? Access Super Admin Login →
          </Link>
        </div>
      </div>
    </div>
  );
}
