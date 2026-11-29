"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import Header from "@/components/Header";
import {
  IconArrowLeft,
  IconArrowRight,
  IconShieldCheck,
  IconChecklist,
  IconMail,
  IconHash,
  IconLoader2,
  IconCircleCheck,
  IconAlertCircle,
  IconSearch,
  IconRefresh,
} from "@tabler/icons-react";
import { GuestBranding, DEFAULT_GUEST_BRANDING } from "@/lib/guest-branding";

interface CheckResponse {
  accredited: boolean;
  on_list: boolean;
  pending_email_click?: boolean;
  election_title?: string;
  election_is_open?: boolean;
  voter_auth_type?: "matric" | "email";
  voter?: {
    name: string;
    email: string | null;
    level: string | null;
    department: string | null;
    constituency: string | null;
  };
  message?: string;
  error?: string;
}

export default function GuestElectionAccreditationCheckPage() {
  const params = useParams();
  const electionId = params?.id as string;

  const [branding, setBranding] = useState<GuestBranding>(DEFAULT_GUEST_BRANDING);
  const [electionTitle, setElectionTitle] = useState("");
  const [electionNotFound, setElectionNotFound] = useState(false);
  const [voterAuthType, setVoterAuthType] = useState<"matric" | "email">("matric");
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckResponse | null>(null);

  useEffect(() => {
    fetch("/api/guest/branding")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setBranding(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`/api/guest/elections/${electionId}/check-accreditation`)
      .then(async (r) => {
        if (r.status === 404) {
          setElectionNotFound(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (!data) return;
        if (data.title) setElectionTitle(data.title);
        if (data.voter_auth_type === "email" || data.voter_auth_type === "matric") {
          setVoterAuthType(data.voter_auth_type);
        }
      })
      .catch(() => {});
  }, [electionId]);

  const handleCheck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const val = identifier.trim();
    if (!val) {
      setError(voterAuthType === "email" ? "Enter your email address." : "Enter your matric number.");
      return;
    }

    setError("");
    setResult(null);
    setLoading(true);

    try {
      const res = await fetch(`/api/guest/elections/${electionId}/check-accreditation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matric_number: val,
          email: val,
          identifier: val,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CheckResponse;
      if (!res.ok) {
        setError(data.error || "Unable to verify accreditation status. Please try again.");
      } else {
        if (data.election_title) setElectionTitle(data.election_title);
        if (data.voter_auth_type === "email" || data.voter_auth_type === "matric") {
          setVoterAuthType(data.voter_auth_type);
        }
        setResult(data);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setIdentifier("");
    setResult(null);
    setError("");
  };

  const accent = branding.pdf_primary_color || "#2563EB";

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFF] font-sans text-black overflow-x-hidden">
      <Header />

      <main className="flex-grow flex items-center justify-center pt-28 pb-16 md:pt-36 md:pb-24">
        <div className="w-full max-w-md px-6">
          <Link
            href="/programs/guest-electoral-session"
            className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-gray-400 hover:text-blue-600 transition-colors"
          >
            <IconArrowLeft size={16} /> Back to Guest Elections
          </Link>

          <div className="mb-8 flex items-center justify-center gap-3">
            {branding.logo_url ? (
              <Image
                src={branding.logo_url}
                alt={branding.organization_acronym || "Guest"}
                width={50}
                height={46}
                className="h-10 w-10 object-contain"
                unoptimized={branding.logo_url.startsWith("http")}
              />
            ) : null}
            <div className="flex flex-col text-left">
              <span className="text-xs font-bold tracking-widest uppercase text-gray-900">
                {branding.cobranding_title}
              </span>
              <span className="text-[10px] text-gray-500 font-medium">
                {branding.faculty_name}
              </span>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-xl shadow-gray-100/50"
          >
            <div
              className="px-8 py-8 text-white transition-all"
              style={{
                background: branding.pdf_primary_color
                  ? `linear-gradient(135deg, ${branding.pdf_primary_color}, #0F172A)`
                  : "linear-gradient(135deg, #2563EB, #1D4ED8)",
              }}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                  <IconChecklist size={20} />
                </div>
                <span className="text-xs font-bold tracking-[0.15em] uppercase text-white/90">
                  Accreditation Checker
                </span>
              </div>
              <h1 className="text-xl font-bold">
                {electionNotFound ? "Election Not Found" : electionTitle || "Loading..."}
              </h1>
              <p className="mt-1.5 text-sm font-medium text-white/80">
                {electionNotFound
                  ? "This accreditation check link is invalid or the election no longer exists."
                  : "Confirm whether your details are captured on the accredited voter list."}
              </p>
            </div>

            <div className="px-8 py-8">
              {electionNotFound ? (
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-5 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-red-700">
                    <IconAlertCircle size={20} className="shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider">Invalid Link</span>
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-gray-800">
                    Please verify the link with your electoral committee and try again.
                  </p>
                </div>
              ) : (
                <>
              <form onSubmit={handleCheck} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    {voterAuthType === "email" ? "Email Address" : "Matric Number"}
                  </label>
                  <div className="relative">
                    {voterAuthType === "email" ? (
                      <IconMail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                    ) : (
                      <IconHash size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                    )}
                    <input
                      type={voterAuthType === "email" ? "email" : "text"}
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        setError("");
                        if (result) setResult(null);
                      }}
                      placeholder={voterAuthType === "email" ? "e.g. voter@student.ui.edu.ng" : "e.g. 220301"}
                      className="w-full rounded-xl border border-gray-200 py-3.5 pl-11 pr-4 text-sm font-medium text-gray-900 outline-none transition-all focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-600">
                    <IconAlertCircle size={15} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!identifier.trim() || loading}
                  style={{ backgroundColor: accent }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <IconLoader2 size={18} className="animate-spin" />
                  ) : (
                    <>
                      <IconSearch size={16} /> Check Accreditation Status
                    </>
                  )}
                </button>
              </form>

              <AnimatePresence mode="wait">
                {result && (
                  <motion.div
                    key={result.accredited ? "ok" : result.pending_email_click ? "pending" : "not-found"}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="mt-6 space-y-4"
                  >
                    {result.accredited && result.voter ? (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
                        <div className="flex items-center gap-2.5 text-emerald-700">
                          <IconCircleCheck size={20} className="shrink-0" />
                          <span className="text-xs font-bold uppercase tracking-wider">Accredited to Vote</span>
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-gray-800">
                          Hello <span className="font-bold text-gray-900">{result.voter.name}</span>, you have been accredited to participate in{" "}
                          <span className="font-bold text-gray-900">{result.election_title || electionTitle || "this election"}</span>
                          {(result.voter_auth_type || voterAuthType) === "matric" && result.voter.email ? (
                            <>
                              {" "}with{" "}
                              <span className="font-bold text-emerald-800 break-all">{result.voter.email}</span>.
                            </>
                          ) : (
                            "."
                          )}
                        </p>
                        {(result.voter.level || result.voter.department || result.voter.constituency) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {result.voter.level && (
                              <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
                                Level: {result.voter.level}
                              </span>
                            )}
                            {result.voter.department && (
                              <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
                                {result.voter.department}
                              </span>
                            )}
                            {result.voter.constituency && (
                              <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
                                Constituency: {result.voter.constituency}
                              </span>
                            )}
                          </div>
                        )}
                        {result.election_is_open && (
                          <div className="pt-2">
                            <Link
                              href={`/programs/guest-electoral-session/${electionId}/auth`}
                              style={{ backgroundColor: accent }}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 transition-opacity"
                            >
                              Proceed to Voting Booth
                              <IconArrowRight size={14} />
                            </Link>
                          </div>
                        )}
                      </div>
                    ) : result.on_list && result.pending_email_click && result.voter ? (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-2.5">
                        <div className="flex items-center gap-2.5 text-amber-700">
                          <IconAlertCircle size={20} className="shrink-0" />
                          <span className="text-xs font-bold uppercase tracking-wider">Email Accreditation Pending</span>
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-gray-800">
                          Hello <span className="font-bold text-gray-900">{result.voter.name}</span>, your details are captured for{" "}
                          <span className="font-bold text-gray-900">{result.election_title || electionTitle || "this election"}</span>, but your email accreditation is still pending.
                          {result.voter.email ? (
                            <>
                              {" "}Please open the accreditation link sent to{" "}
                              <span className="font-bold text-amber-800 break-all">{result.voter.email}</span>.
                            </>
                          ) : null}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-red-200 bg-red-50/70 p-5 space-y-2.5">
                        <div className="flex items-center gap-2.5 text-red-700">
                          <IconAlertCircle size={20} className="shrink-0" />
                          <span className="text-xs font-bold uppercase tracking-wider">Not Accredited</span>
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-gray-800">
                          You have not been accredited to participate in{" "}
                          <span className="font-bold text-gray-900">{result.election_title || electionTitle || "this election"}</span>.
                          Please contact the electoral committee if you believe this is an error.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-gray-50 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                    >
                      <IconRefresh size={14} /> Check Another
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
                </>
              )}

              <div className="mt-6 flex items-center justify-center gap-2 border-t border-gray-100 pt-5 text-[11px] font-medium text-gray-400">
                <IconShieldCheck size={14} className="text-emerald-500" />
                <span>Official voter accreditation verification</span>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
