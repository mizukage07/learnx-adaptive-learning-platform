import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BookOpen, Upload, Library, Plus, Filter, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ManualCardRow = {
  id: number;
  question: string;
  answer: string;
  subject: string | null;
  course: string | null;
  created_at: string;
};

type AiQuestionRow = {
  id: string;
  material_id: string | null;
  question_text: string;
  answer_text: string;
  difficulty: string | null;
  created_at: string;
  materials?: { title: string | null; subject: string | null; course: string | null } | null;
};

type UnifiedFlashcard = {
  id: string;
  source: "manual" | "ai";
  question: string;
  answer: string;
  subject: string | null;
  course: string | null;
  createdAt: string;
  // AI-only extras
  difficulty?: "easy" | "medium" | "hard" | null;
  materialId?: string | null;
  materialTitle?: string | null;
};

export default function FlashcardsPage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [manual, setManual] = useState<ManualCardRow[]>([]);
  const [ai, setAi] = useState<AiQuestionRow[]>([]);

  const [q, setQ] = useState("");
  const [subject, setSubject] = useState<string>("__all__");
  const [course, setCourse] = useState<string>("__all__");

  const sidebarItems = [
    { icon: BookOpen, label: "Flashcards", href: "/flashcards", active: true },
    { icon: Plus, label: "Create Flashcard", href: "/create-flashcard" },
    { icon: Upload, label: "Upload Material", href: "/upload" },
    { icon: Library, label: "Library", href: "/library" },
  ];

  // Fetch both sources
  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        // MANUAL
        const { data: manualRows, error: mErr } = await supabase
          .from("cards")
          .select("id, question, answer, subject, course, created_at")
          .order("created_at", { ascending: false });
        if (mErr) throw mErr;
        setManual(manualRows ?? []);

        // AI (join materials for subject/course/title)
        const { data: aiRows, error: aErr } = await supabase
          .from("questions")
          .select(
            `
            id,
            material_id,
            question_text,
            answer_text,
            difficulty,
            created_at,
            materials:material_id ( title, subject, course )
          `
          )
          .eq("created_by", "ai")
          .order("created_at", { ascending: false });
        if (aErr) throw aErr;
        setAi(aiRows ?? []);
      } catch (e: any) {
        toast({
          title: "Couldn't load flashcards",
          description: e?.message || String(e),
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [toast]);

  // Combine into a single list
  const unified: UnifiedFlashcard[] = useMemo(() => {
    const m = (manual ?? []).map<UnifiedFlashcard>((r) => ({
      id: `manual-${r.id}`,
      source: "manual",
      question: r.question,
      answer: r.answer,
      subject: r.subject ?? null,
      course: r.course ?? null,
      createdAt: r.created_at,
    }));
    const a = (ai ?? []).map<UnifiedFlashcard>((r) => ({
      id: `ai-${r.id}`,
      source: "ai",
      question: r.question_text,
      answer: r.answer_text,
      subject: r.materials?.subject ?? null,
      course: r.materials?.course ?? null,
      createdAt: r.created_at,
      difficulty: (r.difficulty as any) ?? null,
      materialId: r.material_id ?? null,
      materialTitle: r.materials?.title ?? null,
    }));
    // newest first
    return [...a, ...m].sort(
      (x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime()
    );
  }, [manual, ai]);

  // Build Subject/Course options from everything we have
  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    unified.forEach((u) => u.subject && set.add(u.subject));
    return Array.from(set).sort();
  }, [unified]);

  const courseOptions = useMemo(() => {
    const set = new Set<string>();
    unified.forEach((u) => u.course && set.add(u.course));
    return Array.from(set).sort();
  }, [unified]);

  // Apply filters + search
  const filtered = useMemo(() => {
    const qlc = q.trim().toLowerCase();
    return unified.filter((u) => {
      const okSubject = subject === "__all__" || (u.subject ?? "") === subject;
      const okCourse = course === "__all__" || (u.course ?? "") === course;
      const okSearch =
        !qlc ||
        u.question.toLowerCase().includes(qlc) ||
        u.answer.toLowerCase().includes(qlc) ||
        (u.materialTitle ?? "").toLowerCase().includes(qlc);
      return okSubject && okCourse && okSearch;
    });
  }, [unified, q, subject, course]);

  const clearFilters = () => {
    setSubject("__all__");
    setCourse("__all__");
    setQ("");
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <div className="w-64 bg-sidebar border-r border-sidebar-border p-4">
        <div 
          className="flex items-center space-x-2 mb-8 cursor-pointer hover:opacity-80 transition-opacity duration-200"
          onClick={() => navigate("/")}
        >
          <div className="w-8 h-8 bg-gradient-to-r from-brand-purple to-brand-pink rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">FL</span>
          </div>
          <span className="text-sidebar-foreground font-semibold text-xl">FlashLearn</span>
        </div>

        <nav className="space-y-2">
          {sidebarItems.map((item) => (
            <Link
              key={item.label}
              to={item.href}
              className={cn(
                "flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors duration-200",
                item.active
                  ? "bg-brand-purple text-white"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-8">
        <div className="max-w-6xl mx-auto space-y-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">Flashcards</h1>
            <p className="text-muted-foreground">
              Review all your flashcards from manual creation and AI-generated questions
            </p>
          </div>

          {/* Filter and Search */}
          <Card className="p-4 bg-card border-border">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Filter & Search:</span>
              </div>

              <div className="flex flex-col gap-2 md:flex-row md:items-center">
                <Input
                  placeholder="Search question/answer/material…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="md:w-80 bg-input border-border"
                />

                <Select value={subject} onValueChange={setSubject}>
                  <SelectTrigger className="w-44 bg-input border-border">
                    <SelectValue placeholder="Subject" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All subjects</SelectItem>
                    {subjectOptions.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={course} onValueChange={setCourse}>
                  <SelectTrigger className="w-44 bg-input border-border">
                    <SelectValue placeholder="Course" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All courses</SelectItem>
                    {courseOptions.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {(subject !== "__all__" || course !== "__all__" || q) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="border-border hover:bg-accent"
                  >
                    <X className="h-3 w-3 mr-1" />
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-2 text-sm text-muted-foreground">
              Showing {filtered.length} of {unified.length} flashcards
            </div>
          </Card>

          {loading ? (
            <Card className="p-8 text-center bg-card border-border">
              <p className="text-muted-foreground">Loading flashcards…</p>
            </Card>
          ) : filtered.length === 0 ? (
            <Card className="p-8 text-center bg-card border-border">
              <h2 className="text-xl font-semibold text-foreground mb-2">
                {unified.length === 0 ? "No flashcards yet" : "No flashcards match your filters"}
              </h2>
              <p className="text-muted-foreground mb-6">
                {unified.length === 0 
                  ? "Create your first flashcard or upload materials to generate AI flashcards" 
                  : "Try adjusting your filters or create new flashcards"
                }
              </p>
              <div className="flex justify-center gap-4">
                <Button
                  onClick={() => navigate("/create-flashcard")}
                  className="bg-brand-purple hover:bg-brand-purple/90 text-white"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create Flashcard
                </Button>
                <Button
                  onClick={() => navigate("/upload")}
                  variant="outline"
                  className="border-border hover:bg-accent"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Material
                </Button>
                {unified.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    className="border-border hover:bg-accent"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Clear Filters
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((fc) => (
                <Card key={fc.id} className="shadow-sm bg-card border-border">
                  <CardHeader className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={fc.source === "ai" ? "default" : "secondary"}>
                        {fc.source === "ai" ? "AI Generated" : "Manual"}
                      </Badge>
                      {fc.source === "ai" && fc.difficulty && (
                        <Badge variant="outline" className="capitalize">
                          {fc.difficulty}
                        </Badge>
                      )}
                      {fc.subject && <Badge variant="outline">{fc.subject}</Badge>}
                      {fc.course && <Badge variant="outline">{fc.course}</Badge>}
                    </div>

                    <CardTitle className="text-base">
                      {fc.source === "ai" && fc.materialTitle ? (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <BookOpen className="h-3 w-3" />
                          <span className="text-sm">From: {fc.materialTitle}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-sm">Flashcard</span>
                      )}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div>
                      <div className="text-xs font-medium uppercase text-muted-foreground mb-1">
                        Question
                      </div>
                      <div className="text-sm line-clamp-3">{fc.question}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium uppercase text-muted-foreground mb-1">
                        Answer
                      </div>
                      <div className="text-sm line-clamp-3">{fc.answer}</div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      {fc.source === "ai" && fc.materialId ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => navigate(`/study/${fc.materialId}`)}
                            className="bg-brand-purple hover:bg-brand-purple/90 text-white text-xs"
                          >
                            Study Material
                          </Button>
                          <Link
                            to={`/material/${fc.materialId}`}
                            className="text-xs text-brand-purple underline-offset-2 hover:underline"
                          >
                            View Document
                          </Link>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/create-flashcard?edit=${fc.id.replace('manual-', '')}`)}
                          className="text-xs"
                        >
                          Edit
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}