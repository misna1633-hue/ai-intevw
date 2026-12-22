"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
    LayoutDashboard, History, BarChart3, FileText, Settings, HelpCircle,
    Search, Bell, Users, TrendingUp, Shield, Award, Flame,
    Upload, Eye, Code, Code2, UserCheck, Briefcase, Lightbulb, ArrowRight,
    LogOut, CheckCircle2, Sparkles, Trash2, Check, ChevronRight,
    MessageSquare, Mic, Video, PenLine, X, Plus, Download, Printer
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getStoredCV, parseUploadedCVFile, removeStoredCV, saveCV, CandidateCV } from "@/lib/cv-parser";

interface InterviewRecord {
    id: string;
    type: string;
    date: string;
    score: number;
}

interface ResumeEdu { college: string; years: string; degree: string }
interface ResumeExp { company: string; years: string; role: string; details: string }
interface ResumeForm {
    name: string; email: string; phone: string; location: string;
    about: string;
    education: ResumeEdu[];
    experience: ResumeExp[];
    skills: string;
    projects: string;
    extras: string;
}

const emptyResumeForm = (name = "", email = ""): ResumeForm => ({
    name, email, phone: "", location: "",
    about: "",
    education: [{ college: "", years: "", degree: "" }],
    experience: [{ company: "", years: "", role: "", details: "" }],
    skills: "",
    projects: "",
    extras: "",
});

// Builds a clean, ATS-friendly plain-text resume from the form
function buildResumeText(f: ResumeForm): string {
    const out: string[] = [];
    out.push((f.name || "YOUR NAME").toUpperCase());
    const contact = [f.email, f.phone, f.location].filter(Boolean).join(" | ");
    if (contact) out.push(contact);
    out.push("");

    const section = (title: string, lines: string[]) => {
        if (!lines.some((l) => l.trim())) return;
        out.push(`${title}:`);
        out.push("-".repeat(title.length + 1));
        out.push(...lines);
        out.push("");
    };

    section("ABOUT ME", [f.about.trim()]);

    section("EDUCATION", f.education.flatMap((e) => {
        if (!e.college.trim() && !e.degree.trim()) return [];
        return [[e.college.trim(), e.years.trim()].filter(Boolean).join(" | "), e.degree.trim(), ""];
    }));

    section("WORK EXPERIENCE", f.experience.flatMap((e) => {
        if (!e.company.trim() && !e.role.trim()) return [];
        const bullets = e.details.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `- ${l.replace(/^[-•*]\s*/, "")}`);
        return [[e.company.trim(), e.years.trim()].filter(Boolean).join(" | "), e.role.trim(), ...bullets, ""];
    }));

    const skillList = f.skills.split(",").map((x) => x.trim()).filter(Boolean);
    section("SKILLS", [skillList.join(", ")]);

    section("PROJECTS", f.projects.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `- ${l.replace(/^[-•*]\s*/, "")}`));
    section("ADDITIONAL INFORMATION", f.extras.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `- ${l.replace(/^[-•*]\s*/, "")}`));

    return out.join("\n").trim() + "\n";
}

export default function CandidateDashboard() {
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [user, setUser] = useState<any>(null);
    const [history, setHistory] = useState<InterviewRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [cv, setCv] = useState<CandidateCV | null>(null);
    const [isUploadingCV, setIsUploadingCV] = useState(false);
    const [dragActive, setDragActive] = useState(false);
    const [activeTab, setActiveTab] = useState<"dashboard" | "history">("dashboard");
    const [showBuilder, setShowBuilder] = useState(false);
    const [resumeForm, setResumeForm] = useState<ResumeForm>(emptyResumeForm());
    const [builderSaved, setBuilderSaved] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem("candidate_token");
        const storedInfo = localStorage.getItem("interview_user_info");

        if (!token || !storedInfo) {
            router.push("/");
            return;
        }

        const userData = JSON.parse(storedInfo);
        setUser(userData);

        const loadedCv = getStoredCV();
        setCv(loadedCv);

        const fetchHistory = async () => {
            try {
                const response = await fetch(`/api/history?userName=${encodeURIComponent(userData.name)}`);
                if (response.ok) {
                    const data = await response.json();
                    setHistory(data);
                }
            } catch (error) {
                console.error("Error loading history:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchHistory();
    }, [router]);

    // ---------------- Resume maker ----------------
    const openBuilder = () => {
        let form: ResumeForm | null = null;
        try {
            const saved = localStorage.getItem("resume_builder_form");
            if (saved) form = JSON.parse(saved);
        } catch { }
        setResumeForm(form || emptyResumeForm(user?.name || "", user?.email || ""));
        setBuilderSaved(false);
        setShowBuilder(true);
    };

    const updateForm = (patch: Partial<ResumeForm>) => { setResumeForm((f) => ({ ...f, ...patch })); setBuilderSaved(false); };
    const updateEdu = (i: number, patch: Partial<ResumeEdu>) =>
        updateForm({ education: resumeForm.education.map((e, k) => (k === i ? { ...e, ...patch } : e)) });
    const updateExp = (i: number, patch: Partial<ResumeExp>) =>
        updateForm({ experience: resumeForm.experience.map((e, k) => (k === i ? { ...e, ...patch } : e)) });

    const resumeText = buildResumeText(resumeForm);

    const saveBuiltResume = () => {
        const text = resumeText;
        const skills = resumeForm.skills.split(",").map((x) => x.trim()).filter(Boolean);
        const firstEdu = resumeForm.education.find((e) => e.degree.trim() || e.college.trim());
        const roles = resumeForm.experience.map((e) => e.role.trim()).filter(Boolean);
        const cvData: CandidateCV = {
            fileName: `${(resumeForm.name || "My").trim().replace(/\s+/g, "_")}_Resume.txt`,
            fileSize: (new Blob([text]).size / 1024).toFixed(1) + " KB",
            uploadDate: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
            rawText: text.slice(0, 6000),
            readStatus: "ok",
            summary: {
                skills,
                education: firstEdu ? [firstEdu.degree, firstEdu.college].filter(Boolean).join(", ") : undefined,
                roles: roles.length ? roles : ["Candidate / Student"],
            },
        };
        saveCV(cvData);
        try {
            localStorage.setItem("active_interview_cv", JSON.stringify(cvData));
            localStorage.setItem("resume_builder_form", JSON.stringify(resumeForm));
        } catch { }
        setCv(cvData);
        setBuilderSaved(true);
    };

    const downloadResume = () => {
        const blob = new Blob([resumeText], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(resumeForm.name || "My").trim().replace(/\s+/g, "_")}_Resume.txt`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const printResume = () => {
        const esc = resumeText.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const w = window.open("", "_blank");
        if (!w) { alert("Please allow pop-ups to save as PDF."); return; }
        w.document.write(`<html><head><title>${resumeForm.name || "Resume"}</title><style>body{font-family:Arial,Helvetica,sans-serif;padding:40px;white-space:pre-wrap;line-height:1.55;font-size:13px;color:#111}</style></head><body>${esc}</body></html>`);
        w.document.close();
        w.focus();
        w.print();
    };

    const handleCVUpload = async (file: File) => {
        if (!file) return;
        setIsUploadingCV(true);
        try {
            const parsed = await parseUploadedCVFile(file);
            setCv(parsed);
        } catch (e) {
            console.error("Failed to upload CV", e);
        } finally {
            setIsUploadingCV(false);
        }
    };

    const handleCVRemove = () => {
        removeStoredCV();
        setCv(null);
    };

    const handleLogout = () => {
        localStorage.removeItem("candidate_token");
        localStorage.removeItem("interview_user_info");
        localStorage.removeItem("chat_history");
        router.push("/");
    };

    if (loading || !user) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    const firstName = user.name.split(' ')[0];
    const initial = firstName.charAt(0).toUpperCase();

    // Dynamically calculate user statistics from actual interview history
    const totalInterviews = history.length;
    
    const bestScore = totalInterviews > 0
        ? Math.max(0, ...history.map(item => {
            if (typeof item.score === 'number' && item.score > 0) return item.score;
            if (item.evaluation?.overall_score) return item.evaluation.overall_score;
            return 0;
        }))
        : 0;

    const currentStreak = (() => {
        if (!history || history.length === 0) return 0;

        const dateStrings = Array.from(
            new Set(
                history
                    .map(r => {
                        const raw = r.timestamp || r.date;
                        if (!raw) return null;
                        const d = new Date(raw);
                        return isNaN(d.getTime()) ? null : d;
                    })
                    .filter((d): d is Date => d !== null)
                    .map(d => {
                        const year = d.getFullYear();
                        const month = String(d.getMonth() + 1).padStart(2, '0');
                        const day = String(d.getDate()).padStart(2, '0');
                        return `${year}-${month}-${day}`;
                    })
            )
        );

        if (dateStrings.length === 0) return 0;

        const dateSet = new Set(dateStrings);
        const today = new Date();

        const formatDate = (d: Date) => {
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        };

        const todayStr = formatDate(today);
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        const yesterdayStr = formatDate(yesterday);

        if (!dateSet.has(todayStr) && !dateSet.has(yesterdayStr)) {
            return 0;
        }

        let streak = 0;
        let curr = dateSet.has(todayStr) ? new Date(today) : yesterday;

        while (true) {
            const currStr = formatDate(curr);
            if (dateSet.has(currStr)) {
                streak++;
                curr.setDate(curr.getDate() - 1);
            } else {
                break;
            }
        }

        return streak;
    })();

    const getAiLevel = (count: number) => {
        if (count === 0) return { label: "Novice", percentage: 0 };
        if (count < 3) return { label: "Beginner", percentage: Math.round((count / 3) * 100) };
        if (count < 8) return { label: "Intermediate", percentage: Math.round((count / 8) * 100) };
        return { label: "Advanced", percentage: 100 };
    };

    const aiLevel = getAiLevel(totalInterviews);

    return (
        <div className="min-h-screen bg-slate-100 text-slate-900 flex font-sans">
            {/* Left Sidebar Navigation */}
            <aside className="w-64 bg-white border-r border-slate-200 p-6 flex flex-col justify-between hidden md:flex shrink-0 shadow-xs">
                <div className="space-y-8">
                    {/* Brand Logo */}
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-600/30">
                            <Sparkles className="w-5 h-5 text-white" />
                        </div>
                        <span className="font-bold text-lg text-slate-900 tracking-tight">AI Interview</span>
                    </div>

                    {/* Navigation Items */}
                    <nav className="space-y-1.5">
                        <button
                            onClick={() => setActiveTab("dashboard")}
                            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                                activeTab === "dashboard"
                                    ? "bg-blue-50 text-blue-700 border border-blue-200 shadow-xs"
                                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            }`}
                        >
                            <LayoutDashboard size={18} />
                            Dashboard
                        </button>
                        <Link
                            href="/practice"
                            className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all"
                        >
                            <Briefcase size={18} />
                            Interview Practice Area
                        </Link>
                        <button
                            onClick={() => setActiveTab("history")}
                            className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                                activeTab === "history"
                                    ? "bg-blue-50 text-blue-700 border border-blue-200 shadow-xs"
                                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            }`}
                        >
                            <History size={18} />
                            Interview History
                        </button>
                    </nav>
                </div>

                {/* Bottom Sidebar Box: AI Level Progress & Sign Out */}
                <div className="space-y-4">
                    <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-slate-600">AI Level</span>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                                {aiLevel.label}
                            </span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div 
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500" 
                                style={{ width: `${aiLevel.percentage}%` }} 
                            />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">Keep going, {firstName}!</span>
                            <span className="text-slate-900 font-bold">{aiLevel.percentage}%</span>
                        </div>
                    </div>

                    {/* Prominent Sidebar Sign Out Button */}
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold bg-red-50 text-red-700 hover:bg-red-600 hover:text-white border border-red-200 transition-all shadow-xs group"
                    >
                        <div className="flex items-center gap-3">
                            <LogOut size={16} className="group-hover:rotate-12 transition-transform" />
                            <span>Sign Out</span>
                        </div>
                        <span className="text-[10px] bg-red-100 group-hover:bg-white/20 text-red-800 group-hover:text-white px-2 py-0.5 rounded font-semibold border border-red-200">
                            Candidate
                        </span>
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                {/* Top Header Bar */}
                <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-30 shadow-xs">
                    <div className="flex items-center gap-3">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
                            Welcome back, {firstName}! 👋
                        </h1>
                    </div>

                    {/* User Profile Info & Admin Link */}
                    <div className="flex items-center gap-3">
                        <Link
                            href="/admin/student-activity"
                            className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                            title="View all student interview transcripts & session data"
                        >
                            <Shield size={14} />
                            <span className="hidden sm:inline">Admin Oversight</span>
                        </Link>
                        <div className="text-right hidden sm:block">
                            <p className="text-xs font-bold text-slate-900">{user.name}</p>
                            <p className="text-[10px] text-slate-500">Candidate Session</p>
                        </div>
                        <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center font-bold text-white shadow-sm">
                            {initial}
                        </div>
                    </div>
                </header>

                <main className="p-6 sm:p-8 space-y-8 max-w-7xl mx-auto w-full">
                    {/* INLINE DASHBOARD TAB */}
                    {activeTab === "dashboard" && (
                        <>
                            {/* Subtitle message */}
                            <div className="flex justify-between items-center">
                                <p className="text-xs text-slate-500 font-medium">Ready to sharpen your skills today?</p>
                            </div>

                            {/* 3 Stat Cards Row */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                {/* 1. Interviews Done */}
                                <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between space-y-3 shadow-sm">
                                    <div className="flex items-center justify-between">
                                        <div className="w-10 h-10 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center border border-purple-200">
                                            <Shield size={20} />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 font-medium">Interviews Done</p>
                                        <h3 className="text-3xl font-extrabold text-slate-900 mt-1">{totalInterviews}</h3>
                                        <p className="text-xs text-slate-500 mt-1">Total Interviews Completed</p>
                                    </div>
                                </div>

                                {/* 2. Best Score */}
                                <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between space-y-3 shadow-sm">
                                    <div className="flex items-center justify-between">
                                        <div className="w-10 h-10 bg-amber-50 text-amber-700 rounded-xl flex items-center justify-center border border-amber-200">
                                            <Award size={20} />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 font-medium">Best Score</p>
                                        <h3 className="text-3xl font-extrabold text-slate-900 mt-1">{bestScore}%</h3>
                                        <p className="text-xs text-amber-700 font-bold mt-1">Personal Best Achievement</p>
                                    </div>
                                </div>

                                {/* 3. Current Streak */}
                                <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between space-y-3 shadow-sm">
                                    <div className="flex items-center justify-between">
                                        <div className="w-10 h-10 bg-orange-50 text-orange-700 rounded-lg flex items-center justify-center border border-orange-200">
                                            <Flame size={20} />
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 font-medium">Current Streak</p>
                                        <h3 className="text-3xl font-extrabold text-slate-900 mt-1">
                                            {currentStreak} <span className="text-sm font-normal text-slate-500">days</span>
                                        </h3>
                                        <p className="text-xs text-orange-700 font-bold mt-1">Keep up the momentum!</p>
                                    </div>
                                </div>
                            </div>

                            {/* Unified Resume & Upload Card */}
                            <div className="bg-white border border-slate-200 p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
                                {/* Left: Active Resume Details */}
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center shrink-0 border border-purple-200">
                                        <FileText size={24} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-bold text-slate-900">Student Resume & CV</h3>
                                            {cv ? (
                                                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold border border-emerald-300">
                                                    Active Profile
                                                </span>
                                            ) : (
                                                <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold border border-amber-300">
                                                    No Custom CV Attached
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-600 mt-1">
                                            {cv ? (
                                                <>File: <span className="text-slate-900 font-bold">{cv.fileName}</span> • Uploaded {cv.uploadDate}</>
                                            ) : (
                                                "Upload your PDF, DOCX or TXT resume, or make one right here, to customize the AI interview questions."
                                            )}
                                        </p>
                                    </div>
                                </div>

                                {/* Right Actions: View, Upload/Browse, & Remove */}
                                <div className="flex items-center gap-3 w-full md:w-auto justify-end flex-wrap">
                                    {cv && (
                                        <button
                                            onClick={handleCVRemove}
                                            className="px-3 py-2.5 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5"
                                        >
                                            <Trash2 size={14} />
                                            Remove
                                        </button>
                                    )}

                                    <button
                                        onClick={openBuilder}
                                        className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/20 flex items-center gap-2 cursor-pointer"
                                    >
                                        <PenLine size={14} />
                                        {typeof window !== "undefined" && localStorage.getItem("resume_builder_form") ? "Edit Resume" : "Make Resume"}
                                    </button>

                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                                        onDragLeave={() => setDragActive(false)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setDragActive(false);
                                            if (e.dataTransfer.files?.[0]) handleCVUpload(e.dataTransfer.files[0]);
                                        }}
                                        className={`px-4 py-2.5 rounded-xl border border-dashed text-xs transition-all flex items-center gap-2 cursor-pointer ${
                                            dragActive ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-300 bg-slate-50 hover:border-slate-400 text-slate-700"
                                        }`}
                                    >
                                        <Upload size={14} className="text-slate-500" />
                                        <span className="font-bold">
                                            {isUploadingCV ? "Uploading..." : cv ? "Replace CV" : "Upload Resume"}
                                        </span>
                                    </button>

                                    <input 
                                        ref={fileInputRef}
                                        type="file" 
                                        accept=".pdf,.docx,.txt" 
                                        className="hidden" 
                                        onChange={(e) => {
                                            if (e.target.files?.[0]) {
                                                handleCVUpload(e.target.files[0]);
                                                e.target.value = "";
                                            }
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Prominent Unified "Start AI Interview" Card */}
                            <div className="bg-white border border-slate-200 p-8 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg relative overflow-hidden group">
                                <div className="space-y-2 text-center md:text-left relative z-10">
                                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-700 rounded-full text-xs font-bold">
                                        <Sparkles size={14} />
                                        Live AI Interview Session
                                    </div>
                                    <h2 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight">
                                        Start New AI Interview Round
                                    </h2>
                                    <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                                        Practice Technical, HR, and Managerial rounds tailored to your CV. Supports Text Chat, Voice Speech-to-Text, and Video AI Webcam simulation.
                                    </p>
                                </div>

                                <div className="flex items-center gap-4 shrink-0 relative z-10 w-full md:w-auto justify-center md:justify-end">
                                    <Link
                                        href="/interview/setup"
                                        className="w-full md:w-auto px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center gap-3 transition-all hover:scale-105 active:scale-95"
                                    >
                                        <Sparkles size={18} className="fill-white" />
                                        <span>Start AI Interview</span>
                                        <ArrowRight size={18} />
                                    </Link>
                                </div>
                            </div>

                            {/* Recent Activity & Expert Tip */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                {/* Recent Activity */}
                                <div className="lg:col-span-2 bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-sm">
                                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                                        <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Recent Activity</h3>
                                        <button onClick={() => setActiveTab("history")} className="text-xs font-semibold text-blue-600 hover:underline">
                                            View all
                                        </button>
                                    </div>
                                    <div className="space-y-3">
                                        {history.length > 0 ? (
                                            history.slice(0, 3).map((item, idx) => (
                                                <div key={idx} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center border border-blue-200">
                                                            <Code2 size={16} />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-bold text-slate-900 capitalize">{item.interview_type || "Technical"} Round</p>
                                                            <p className="text-[10px] text-slate-500 mt-0.5">{new Date(item.timestamp).toLocaleDateString()}</p>
                                                        </div>
                                                    </div>
                                                    <div className="w-8 h-8 rounded-full border-2 border-emerald-600 flex items-center justify-center text-[10px] font-bold text-emerald-700 bg-emerald-50">
                                                        {item.evaluation?.overall_score || 85}%
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <p className="text-xs text-slate-500">No recent activity logged yet.</p>
                                        )}
                                    </div>
                                </div>

                                {/* Expert Tip of the Day */}
                                <div className="bg-white border border-slate-200 p-6 rounded-2xl space-y-3 relative overflow-hidden flex flex-col justify-between shadow-sm">
                                    <div>
                                        <div className="flex items-center gap-2 mb-3">
                                            <Lightbulb size={18} className="text-amber-500" />
                                            <h3 className="text-xs font-bold text-slate-900">Expert Tip of the Day</h3>
                                        </div>
                                        <div className="text-slate-400 text-3xl font-serif font-bold leading-none mb-1">“</div>
                                        <p className="text-xs text-slate-700 leading-relaxed font-medium">
                                            Maintain eye contact and speak clearly. It boosts your confidence and leaves a great impression.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {/* INLINE INTERVIEW HISTORY TAB */}
                    {activeTab === "history" && (
                        <div className="space-y-6">
                            {/* Header summary */}
                            <div className="bg-white border border-slate-200 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                                        <History className="text-blue-600 w-5 h-5" />
                                        Interview History & Performance Records
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Review your completed interview sessions, timing performance, and evaluation transcripts.
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-xs bg-blue-50 text-blue-700 px-3 py-1.5 rounded-xl border border-blue-200 font-bold">
                                        {history.length} Sessions Logged
                                    </span>
                                </div>
                            </div>

                            {/* History Table Container */}
                            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                                {history.length === 0 ? (
                                    <div className="p-12 text-center space-y-3">
                                        <div className="w-12 h-12 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto">
                                            <History size={24} />
                                        </div>
                                        <h3 className="text-sm font-bold text-slate-900">No Interview Sessions Found</h3>
                                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                            You haven't completed any interview rounds yet. Start a session from the Dashboard to log performance records.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                                <tr>
                                                    <th className="px-6 py-4">Session Date</th>
                                                    <th className="px-6 py-4">Interview Mode</th>
                                                    <th className="px-6 py-4">Questions Answered</th>
                                                    <th className="px-6 py-4">Duration</th>
                                                    <th className="px-6 py-4">Overall Score</th>
                                                    <th className="px-6 py-4 text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200">
                                                {history.map((item, idx) => (
                                                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                                                        <td className="px-6 py-4 font-bold text-slate-900">
                                                            {new Date(item.timestamp).toLocaleDateString()} at {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <span className="capitalize px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold border border-blue-200">
                                                                {item.interview_type || "Technical"} Round
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 text-slate-700">
                                                            {item.session_telemetry?.questions_answered || 10} / 20 Questions
                                                        </td>
                                                        <td className="px-6 py-4 text-slate-700 font-mono">
                                                            {item.session_telemetry?.formatted_duration || "08:30"}
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <span className={`font-bold px-2.5 py-1 rounded-lg ${
                                                                (item.evaluation?.overall_score || 75) >= 80 
                                                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                                                    : "bg-amber-50 text-amber-800 border border-amber-200"
                                                            }`}>
                                                                {item.evaluation?.overall_score || 75}%
                                                            </span>
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <button
                                                                onClick={() => router.push(`/feedback`)}
                                                                className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white rounded-xl font-bold transition-all border border-blue-200"
                                                            >
                                                                View Report
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {/* Resume Maker Modal */}
            {showBuilder && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
                    <div className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl my-6 border border-slate-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">Make Your Resume</h2>
                                <p className="text-xs text-slate-500">Fill in the details. Your resume is built on the right and saved as your active CV.</p>
                            </div>
                            <button onClick={() => setShowBuilder(false)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-600"><X size={18} /></button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
                            {/* Form */}
                            <div className="space-y-5 max-h-[70vh] overflow-y-auto pr-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <input value={resumeForm.name} onChange={(e) => updateForm({ name: e.target.value })} placeholder="Full name" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input value={resumeForm.email} onChange={(e) => updateForm({ email: e.target.value })} placeholder="Email" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input value={resumeForm.phone} onChange={(e) => updateForm({ phone: e.target.value })} placeholder="Phone (10 digits)" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input value={resumeForm.location} onChange={(e) => updateForm({ location: e.target.value })} placeholder="City, State" className="px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-700">About me</label>
                                    <textarea value={resumeForm.about} onChange={(e) => updateForm({ about: e.target.value })} rows={3} placeholder="2-3 lines about you and your goals" className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700">Education</label>
                                        <button onClick={() => updateForm({ education: [...resumeForm.education, { college: "", years: "", degree: "" }] })} className="text-xs font-bold text-blue-700 flex items-center gap-1"><Plus size={12} /> Add</button>
                                    </div>
                                    {resumeForm.education.map((e, i) => (
                                        <div key={i} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2 relative">
                                            {resumeForm.education.length > 1 && (
                                                <button onClick={() => updateForm({ education: resumeForm.education.filter((_, k) => k !== i) })} className="absolute top-2 right-2 text-slate-400 hover:text-red-600"><X size={14} /></button>
                                            )}
                                            <input value={e.college} onChange={(ev) => updateEdu(i, { college: ev.target.value })} placeholder="College / University" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                            <div className="grid grid-cols-2 gap-2">
                                                <input value={e.years} onChange={(ev) => updateEdu(i, { years: ev.target.value })} placeholder="Years, e.g. 2023 - 2027" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                                <input value={e.degree} onChange={(ev) => updateEdu(i, { degree: ev.target.value })} placeholder="Degree / course" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700">Experience / Internships</label>
                                        <button onClick={() => updateForm({ experience: [...resumeForm.experience, { company: "", years: "", role: "", details: "" }] })} className="text-xs font-bold text-blue-700 flex items-center gap-1"><Plus size={12} /> Add</button>
                                    </div>
                                    {resumeForm.experience.map((e, i) => (
                                        <div key={i} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2 relative">
                                            {resumeForm.experience.length > 1 && (
                                                <button onClick={() => updateForm({ experience: resumeForm.experience.filter((_, k) => k !== i) })} className="absolute top-2 right-2 text-slate-400 hover:text-red-600"><X size={14} /></button>
                                            )}
                                            <div className="grid grid-cols-2 gap-2">
                                                <input value={e.company} onChange={(ev) => updateExp(i, { company: ev.target.value })} placeholder="Company" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                                <input value={e.years} onChange={(ev) => updateExp(i, { years: ev.target.value })} placeholder="Years" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                            </div>
                                            <input value={e.role} onChange={(ev) => updateExp(i, { role: ev.target.value })} placeholder="Role / job title" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                            <textarea value={e.details} onChange={(ev) => updateExp(i, { details: ev.target.value })} rows={3} placeholder="What you did (one point per line)" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-700">Skills <span className="font-normal text-slate-500">(separate with commas)</span></label>
                                    <textarea value={resumeForm.skills} onChange={(e) => updateForm({ skills: e.target.value })} rows={2} placeholder="Python, SQL, React, Communication" className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-700">Projects <span className="font-normal text-slate-500">(one per line)</span></label>
                                    <textarea value={resumeForm.projects} onChange={(e) => updateForm({ projects: e.target.value })} rows={3} placeholder="Student portal using React and Node.js" className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-700">Certificates / Achievements <span className="font-normal text-slate-500">(one per line)</span></label>
                                    <textarea value={resumeForm.extras} onChange={(e) => updateForm({ extras: e.target.value })} rows={2} className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>
                            </div>

                            {/* Live preview */}
                            <div className="flex flex-col gap-3">
                                <p className="text-xs font-bold text-slate-700">Live preview</p>
                                <pre className="flex-1 max-h-[60vh] overflow-auto bg-slate-900 text-slate-100 text-xs leading-relaxed p-5 rounded-2xl whitespace-pre-wrap font-mono">{resumeText}</pre>
                                <div className="flex flex-wrap items-center gap-2">
                                    <button onClick={saveBuiltResume} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-emerald-600/20">
                                        <CheckCircle2 size={14} /> Save as my CV
                                    </button>
                                    <button onClick={downloadResume} className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2">
                                        <Download size={14} /> Download .TXT
                                    </button>
                                    <button onClick={printResume} className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-2">
                                        <Printer size={14} /> Save as PDF
                                    </button>
                                    {builderSaved && <span className="text-xs font-bold text-emerald-700">Saved. This is now your active CV.</span>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
