import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Trophy, Download, RotateCcw, FileText, Mail, Award, Send, Trash2 } from "lucide-react";
import PrintReportButton from "@/components/PrintReportButton";
import { toast } from "@/components/ui/use-toast";
import { getGradeClassification } from "@/lib/grade-utils";
import StatementOfResult from "@/components/exams/StatementOfResult";
import SendResultsDialog from "@/components/exams/SendResultsDialog";
import DangerConfirmDialog from "@/components/exams/DangerConfirmDialog";
import { logAudit } from "@/lib/audit";
import { useAuth } from "@/hooks/useAuth";
import MessageFilteredMembersDialog from "@/components/analytics/MessageFilteredMembersDialog";
import { ordinal, PositionBadge, buildRankMap } from "@/lib/rank-utils";
import { bulkDownloadCertificates } from "@/lib/bulk-certificates";
import { matchesTrainingType } from "@/lib/certificate-template-lookup";
import { useExamSessionFilter } from "@/contexts/ExamSessionFilterContext";
import { csvSafeCell } from "@/lib/csv-safe";





function downloadCSV(filename, headers, rows) {
  const escape = (v) => csvSafeCell(v);
  const csv = [headers.map(escape).join(","), ...rows.map(r => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CourseResultsView({ course }) {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [statementMember, setStatementMember] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [sendingBulk, setSendingBulk] = useState(false);
  const [deleteMember, setDeleteMember] = useState(null);
  const [sendDialog, setSendDialog] = useState(null); // { memberIds: string[] }
  const [msgTargets, setMsgTargets] = useState(null);
  const toRecipient = (m) => ({
    id: m.id,
    first_name: m.first_name,
    last_name: m.last_name,
    email: m.email,
    phone: m.phone,
    user_id: m.user_id || null,
  });

  const classifications = course.grade_classifications || [
    { label: "Distinction", min_percentage: 75 },
    { label: "Merit", min_percentage: 65 },
    { label: "Pass", min_percentage: 50 },
  ];

  const { sessionId: editionId, isAll: isAllEditions, isUnassigned: isUnassignedEdition } = useExamSessionFilter();

  const { data: subjects = [] } = useQuery({
    queryKey: ["exam-subjects", course.id, editionId],
    queryFn: async () => {
      let q = supabase
        .from("exam_subjects")
        .select("*")
        .eq("course_id", course.id)
        .eq("tenant_id", course.tenant_id)
        .eq("is_active", true);
      if (isUnassignedEdition) q = q.is("session_id", null);
      else if (!isAllEditions) q = q.eq("session_id", editionId);
      const { data, error } = await q.order("sort_order");
      if (error) throw error;
      return data;
    },
    enabled: !!course.id,
  });


  const subjectIds = subjects.map(s => s.id);

  const { data: attempts = [], isLoading } = useQuery({
    queryKey: ["course-attempts", course.id, subjectIds],
    queryFn: async () => {
      if (subjectIds.length === 0) return [];
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*, members(first_name, last_name, email, phone, user_id)")
        .eq("tenant_id", course.tenant_id)
        .in("subject_id", subjectIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: subjectIds.length > 0,
  });

  const allowRetakeMutation = useMutation({
    mutationFn: async ({ memberId, subjectId }) => {
      // Find the latest failed attempt for this member+subject
      const memberAttempts = attempts
        .filter(a => a.member_id === memberId && a.subject_id === subjectId && a.passed === false)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      if (memberAttempts.length === 0) throw new Error("No failed attempt found");
      const { error } = await supabase
        .from("exam_attempts")
        .update({ retake_allowed: true })
        .eq("id", memberAttempts[0].id)
        .eq("tenant_id", course.tenant_id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-attempts"] });
      toast({ title: "Retake allowed for this member" });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteResultMutation = useMutation({
    mutationFn: async ({ memberId }) => {
      if (subjectIds.length === 0) throw new Error("No subjects");
      const { error: attErr } = await supabase
        .from("exam_attempts")
        .delete()
        .eq("member_id", memberId)
        .eq("tenant_id", course.tenant_id)
        .in("subject_id", subjectIds);
      if (attErr) throw attErr;
      const { error: tcErr } = await supabase
        .from("training_completions")
        .delete()
        .eq("member_id", memberId)
        .eq("tenant_id", course.tenant_id)
        .eq("training_type", course.name);
      if (tcErr) throw tcErr;
      await logAudit(
        "course_result_delete",
        "exam_attempts",
        memberId,
        { course_id: course.id, course_name: course.name, subject_ids: subjectIds },
        course.tenant_id,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-attempts"] });
      qc.invalidateQueries({ queryKey: ["training-completions"] });
      toast({ title: "Course result deleted", description: "All attempts and any certificate for this member have been removed." });
      setDeleteMember(null);
    },
    onError: (err) => toast({ title: "Delete failed", description: err.message, variant: "destructive" }),
  });



  // Group by member
  const memberMap = {};
  attempts.forEach(a => {
    if (!a.subject_id) return;
    if (!memberMap[a.member_id]) {
      memberMap[a.member_id] = {
        name: `${a.members?.first_name || ""} ${a.members?.last_name || ""}`.trim(),
        first_name: a.members?.first_name || "",
        last_name: a.members?.last_name || "",
        email: a.members?.email || null,
        phone: a.members?.phone || null,
        user_id: a.members?.user_id || null,
        subjects: {},
        totalScore: 0,
        totalPoints: 0,
      };
    }
    const m = memberMap[a.member_id];
    const pct = a.total_points > 0 ? a.score / a.total_points : 0;
    const existing = m.subjects[a.subject_id];
    const existingPct = existing ? (existing.total_points > 0 ? existing.score / existing.total_points : 0) : -1;

    if (!existing || pct > existingPct) {
      if (existing) {
        m.totalScore -= existing.score;
        m.totalPoints -= existing.total_points;
      }
      m.subjects[a.subject_id] = { score: a.score, total_points: a.total_points };
      m.totalScore += a.score;
      m.totalPoints += a.total_points;
    }
  });

  const members = Object.entries(memberMap).map(([id, m]) => ({
    id,
    ...m,
    percentage: m.totalPoints > 0 ? (m.totalScore / m.totalPoints) * 100 : 0,
    subjectsTaken: Object.keys(m.subjects).length,
    passed: m.totalPoints > 0 && ((m.totalScore / m.totalPoints) * 100) >= course.pass_mark_percentage,
    grade: getGradeClassification(m.totalPoints > 0 ? (m.totalScore / m.totalPoints) * 100 : 0, classifications),
  }));

  // Overall position (1st, 2nd, 3rd ...) - only students who completed every subject
  const positionByMember = buildRankMap(
    members,
    (m) => m.id,
    (m) => (subjects.length > 0 && m.subjectsTaken === subjects.length && m.totalPoints > 0 ? m.percentage : null),
    "desc"
  );

  const totalParticipants = members.length;
  const totalPassed = members.filter(m => m.passed && m.subjectsTaken === subjects.length).length;

  const buildPrintRows = () => ({
    title: `${course.name} - Course Results`,
    headers: ["Position", "Member", ...subjects.map(s => s.name), "Total", "%", "Status"],
    rows: [...members]
      .sort((a, b) => (positionByMember.get(a.id) ?? 9999) - (positionByMember.get(b.id) ?? 9999))
      .map(m => [
        positionByMember.get(m.id) ? ordinal(positionByMember.get(m.id)) : "-",
        m.name,
        ...subjects.map(s => {
          const sub = m.subjects[s.id];
          return sub ? `${sub.score}/${sub.total_points}` : "-";
        }),
        `${m.totalScore}/${m.totalPoints}`,
        `${Math.round(m.percentage)}%`,
        m.passed && m.subjectsTaken === subjects.length ? "Passed" : "Incomplete",
      ]),
  });

  const handleDownloadCourseCSV = () => {
    const headers = ["Position", "Member", ...subjects.map(s => s.name), "Total Score", "Total Points", "%", "Status"];
    const rows = [...members]
      .sort((a, b) => (positionByMember.get(a.id) ?? 9999) - (positionByMember.get(b.id) ?? 9999))
      .map(m => [
        positionByMember.get(m.id) ? ordinal(positionByMember.get(m.id)) : "",
        m.name,
        ...subjects.map(s => {
          const sub = m.subjects[s.id];
          return sub ? `${sub.score}/${sub.total_points}` : "-";
        }),
        m.totalScore,
        m.totalPoints,
        `${Math.round(m.percentage)}%`,
        m.passed && m.subjectsTaken === subjects.length ? "Passed" : "Incomplete",
      ]);
    downloadCSV(`${course.name}_results.csv`, headers, rows);
  };

  const handleDownloadSubjectCSV = (subject) => {
    const subjectMembers = [];
    attempts.forEach(a => {
      if (a.subject_id !== subject.id) return;
      const existing = subjectMembers.find(sm => sm.memberId === a.member_id);
      const pct = a.total_points > 0 ? (a.score / a.total_points) * 100 : 0;
      if (!existing) {
        subjectMembers.push({
          memberId: a.member_id,
          name: `${a.members?.first_name || ""} ${a.members?.last_name || ""}`.trim(),
          score: a.score, totalPoints: a.total_points, pct,
          passed: pct >= (subject.pass_mark_percentage ?? 50),
        });
      } else if (pct > existing.pct) {
        existing.score = a.score;
        existing.totalPoints = a.total_points;
        existing.pct = pct;
        existing.passed = pct >= (subject.pass_mark_percentage ?? 50);
      }
    });
    const subjectPositions = buildRankMap(
      subjectMembers,
      (m) => m.memberId,
      (m) => (m.totalPoints > 0 ? m.pct : null),
      "desc"
    );
    const headers = ["Position", "Member", "Score", "Total Points", "%", "Pass Mark", "Status"];
    const rows = [...subjectMembers]
      .sort((a, b) => (subjectPositions.get(a.memberId) ?? 9999) - (subjectPositions.get(b.memberId) ?? 9999))
      .map(m => [
        subjectPositions.get(m.memberId) ? ordinal(subjectPositions.get(m.memberId)) : "",
        m.name, m.score, m.totalPoints, `${Math.round(m.pct)}%`, `${subject.pass_mark_percentage ?? 50}%`, m.passed ? "Passed" : "Failed",
      ]);
    downloadCSV(`${course.name}_${subject.name}_results.csv`, headers, rows);
  };


  const completedMembers = useMemo(() => members.filter(m => m.subjectsTaken === subjects.length), [members, subjects.length]);
  const passedMembers = useMemo(() => completedMembers.filter(m => m.passed), [completedMembers]);

  const toggleSelect = (id) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const selectAllPassed = () => setSelected(new Set(passedMembers.map(m => m.id)));
  const selectAllCompleted = () => setSelected(new Set(completedMembers.map(m => m.id)));
  const clearSelection = () => setSelected(new Set());

  const sendStatements = async (memberIds) => {
    if (memberIds.length === 0) return;
    setSendingBulk(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-statement-email", {
        body: { member_ids: memberIds, course_id: course.id, tenant_id: course.tenant_id },
      });
      if (error) throw error;
      toast({
        title: "Statements sent",
        description: `${data?.sent ?? 0} sent${data?.failed ? `, ${data.failed} failed` : ""}`,
      });
      clearSelection();
    } catch (e) {
      toast({ title: "Failed to send statements", description: e.message, variant: "destructive" });
    } finally {
      setSendingBulk(false);
    }
  };

  // Generate certificates without notifying the student.
  const issueCertificates = async (memberIds) => {
    const eligible = memberIds.filter(id => passedMembers.some(pm => pm.id === id));
    if (eligible.length === 0) {
      toast({ title: "No eligible members", description: "Certificates can only be issued to members who passed the course.", variant: "destructive" });
      return;
    }
    setSendingBulk(true);
    try {
      const { data: existing } = await supabase
        .from("training_completions")
        .select("member_id")
        .eq("training_type", course.name)
        .eq("tenant_id", course.tenant_id)
        .in("member_id", eligible);
      const existingSet = new Set((existing || []).map(r => r.member_id));

      let ok = 0, fail = 0;
      for (const id of eligible) {
        try {
          const { data, error } = await supabase.functions.invoke("issue-certificate", {
            body: {
              member_id: id,
              training_type: course.name,
              tenant_id: course.tenant_id,
              reissue: existingSet.has(id),
              release_to_student: false,
            },
          });
          if (error || !data?.success) fail++; else ok++;
        } catch { fail++; }
      }
      qc.invalidateQueries({ queryKey: ["training-completions"] });
      toast({
        title: fail === 0 ? "Certificates issued" : "Certificates partially issued",
        description: `${ok} issued (not sent to students)${fail ? `, ${fail} failed` : ""}`,
        variant: fail && !ok ? "destructive" : undefined,
      });
      clearSelection();
    } finally {
      setSendingBulk(false);
    }
  };

  // Release already-issued certificates to the students.
  const releaseCertificates = async (memberIds) => {
    setSendingBulk(true);
    try {
      const { data: existing } = await supabase
        .from("training_completions")
        .select("id, member_id, training_type")
        .eq("training_type", course.name)
        .eq("tenant_id", course.tenant_id)
        .in("member_id", memberIds);
      if (!existing || existing.length === 0) {
        toast({ title: "Nothing to send", description: "Issue the certificates first.", variant: "destructive" });
        return;
      }
      let ok = 0, fail = 0;
      for (const row of existing) {
        try {
          const { data, error } = await supabase.functions.invoke("issue-certificate", {
            body: {
              mode: "send",
              member_id: row.member_id,
              training_type: row.training_type,
              tenant_id: course.tenant_id,
              completion_id: row.id,
            },
          });
          if (error || !data?.success) fail++; else ok++;
        } catch { fail++; }
      }
      qc.invalidateQueries({ queryKey: ["training-completions"] });
      const skipped = memberIds.length - existing.length;
      toast({
        title: fail === 0 ? "Certificates sent" : "Certificates partially sent",
        description: `${ok} sent${fail ? `, ${fail} failed` : ""}${skipped ? ` (${skipped} skipped - not issued yet)` : ""}`,
        variant: fail && !ok ? "destructive" : undefined,
      });
      clearSelection();
    } finally {
      setSendingBulk(false);
    }
  };

  const sendCertificates = async (memberIds) => {

    const eligible = memberIds.filter(id => passedMembers.some(pm => pm.id === id));
    if (eligible.length === 0) {
      toast({ title: "No eligible members", description: "Certificates can only be sent to members who passed the course.", variant: "destructive" });
      return;
    }
    setSendingBulk(true);
    try {
      // Fetch existing completions so we correctly set reissue only where a completion already exists.
      const { data: existing } = await supabase
        .from("training_completions")
        .select("member_id")
        .eq("training_type", course.name)
        .eq("tenant_id", course.tenant_id)
        .in("member_id", eligible);
      const existingSet = new Set((existing || []).map(r => r.member_id));

      let ok = 0, fail = 0;
      for (const id of eligible) {
        try {
          const { data, error } = await supabase.functions.invoke("issue-certificate", {
            body: {
              member_id: id,
              training_type: course.name,
              tenant_id: course.tenant_id,
              reissue: existingSet.has(id),
              admin_override: true,
              send_certificate_email: true,
            },
          });
          if (error || !data?.success) fail++; else ok++;
        } catch { fail++; }
      }
      qc.invalidateQueries({ queryKey: ["training-completions"] });
      qc.invalidateQueries({ queryKey: ["course-attempts"] });
      const skipped = memberIds.length - eligible.length;
      toast({
        title: fail === 0 ? "Certificates sent" : "Certificates partially sent",
        description: `${ok} emailed${fail ? `, ${fail} failed` : ""}${skipped ? ` (${skipped} skipped - not passed)` : ""}`,
        variant: fail && !ok ? "destructive" : undefined,
      });
      clearSelection();
    } finally {
      setSendingBulk(false);
    }
  };

  const bulkDownloadStatements = async (mode) => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setSendingBulk(true);
    const CHUNK = 15;
    const chunks = [];
    for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
    try {
      let done = 0;
      let part = 0;
      for (const chunk of chunks) {
        part += 1;
        toast({
          title: "Preparing statements",
          description: `${done} of ${ids.length}…`,
        });
        const { data, error } = await supabase.functions.invoke("render-statements-bulk", {
          body: {
            tenant_id: course.tenant_id,
            course_id: course.id,
            member_ids: chunk,
            mode,
            part,
            part_total: chunks.length,
          },
        });
        if (error) throw error;
        if (data?.signed_url) {
          const a = document.createElement("a");
          a.href = data.signed_url;
          a.download = "";
          a.rel = "noopener";
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        done += data?.generated ?? chunk.length;
        const skipped = (data?.failed || []).length;
        if (skipped) {
          toast({
            title: "Some statements skipped",
            description: `${skipped} student(s) had no result data.`,
            variant: "destructive",
          });
        }
      }
      toast({
        title: mode === "zip" ? "Statements of Result ZIP ready" : "Statements of Result PDF ready",
        description: chunks.length > 1
          ? `${done} statement(s) generated across ${chunks.length} files.`
          : `${done} statement(s) generated.`,
      });
    } catch (e) {
      const msg = String(e?.message || "");
      toast({
        title: "Bulk download failed",
        description: /timeout|cpu|non-2xx|Failed to send/i.test(msg)
          ? "The download timed out. Try selecting fewer students and downloading again."
          : msg,
        variant: "destructive",
      });
    } finally {
      setSendingBulk(false);
    }
  };

  const bulkDownloadCerts = async (mode) => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setSendingBulk(true);
    try {
      const { data, error } = await supabase
        .from("training_completions")
        .select("id, member_id, training_type, certificate_number, certificate_url")
        .eq("tenant_id", course.tenant_id)
        .in("member_id", ids);
      if (error) throw error;

      const forCourse = (data || []).filter((c) => matchesTrainingType(c.training_type, course));
      const certs = forCourse.filter((c) => c.certificate_url);
      const missing = ids.length - certs.length;
      if (certs.length === 0) {
        toast({
          title: "No certificates to download",
          description: forCourse.length
            ? `${forCourse.length} student(s) have a certificate record but no stored file.`
            : "No certificates issued yet - use Preview & Send to issue them first.",
          variant: "destructive",
        });
        return;
      }


      const base = `${course.name.replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "course"}-certificates`;
      const { downloaded } = await bulkDownloadCertificates({
        certs,
        mode,
        tenantId: course.tenant_id,
        baseName: base,
        onProgress: (n, total) => {
          if (n === 1 || n % 5 === 0) {
            toast({ title: "Preparing certificates", description: `${n} of ${total}…` });
          }
        },
      });

      toast({
        title: mode === "zip" ? "Certificates ZIP downloaded" : "Certificates PDF downloaded",
        description: `${downloaded} certificate(s)${missing ? ` - ${missing} skipped (no certificate issued)` : ""}.`,
      });
    } catch (e) {
      toast({ title: "Bulk download failed", description: e.message, variant: "destructive" });
    } finally {
      setSendingBulk(false);
    }
  };






  return (
    <>
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base font-display flex items-center gap-2">
            <Trophy className="h-4 w-4 text-primary" /> {course.name} - Course Results
          </CardTitle>
          <div className="flex gap-2">
            {members.length > 0 && (
              <>
                <Button variant="outline" size="sm" className="gap-1.5" onClick={handleDownloadCourseCSV}>
                  <Download className="h-3.5 w-3.5" /> Download CSV
                </Button>
                <PrintReportButton buildRows={buildPrintRows} label="Print Results" />
              </>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : members.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No exam attempts for this course yet.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 mb-4 text-sm">
              <div className="px-3 py-2 rounded-lg bg-muted">
                <span className="text-muted-foreground">Participants:</span> <strong>{totalParticipants}</strong>
              </div>
              <div className="px-3 py-2 rounded-lg bg-muted">
                <span className="text-muted-foreground">Passed:</span> <strong>{totalPassed}</strong>
              </div>
              <div className="px-3 py-2 rounded-lg bg-muted">
                <span className="text-muted-foreground">Pass mark:</span> <strong>{course.pass_mark_percentage}%</strong>
              </div>
            </div>

            {/* Per-subject CSV downloads */}
            {subjects.length > 1 && (
              <div className="flex flex-wrap gap-2 mb-4">
                <span className="text-xs text-muted-foreground self-center">Subject CSV:</span>
                {subjects.map(s => (
                  <Button key={s.id} variant="ghost" size="sm" className="text-xs h-7 gap-1" onClick={() => handleDownloadSubjectCSV(s)}>
                    <Download className="h-3 w-3" /> {s.name}
                  </Button>
                ))}
              </div>
            )}

            {isAdmin && completedMembers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mb-3 p-2.5 rounded-lg bg-primary/5 border border-primary/20">
                <span className="text-xs font-medium text-muted-foreground mr-1">
                  Admin: {selected.size} selected
                </span>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={selectAllCompleted} disabled={sendingBulk}>All completed</Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={selectAllPassed} disabled={sendingBulk}>All passed</Button>
                {selected.size > 0 && (
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={clearSelection} disabled={sendingBulk}>Clear</Button>
                )}
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  onClick={() => setMsgTargets(passedMembers.map(toRecipient))}
                  disabled={passedMembers.length === 0}
                >
                  <Mail className="h-3 w-3" /> Message passed ({passedMembers.length})
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  onClick={() => setMsgTargets(members.filter(m => !(m.passed && m.subjectsTaken === subjects.length)).map(toRecipient))}
                  disabled={members.every(m => m.passed && m.subjectsTaken === subjects.length)}
                >
                  <Mail className="h-3 w-3" /> Message incomplete
                </Button>
                {selected.size > 0 && (
                  <Button
                    variant="outline" size="sm" className="h-7 text-xs gap-1"
                    onClick={() => setMsgTargets(members.filter(m => selected.has(m.id)).map(toRecipient))}
                  >
                    <Mail className="h-3 w-3" /> Message selected
                  </Button>
                )}
                <div className="flex-1" />
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => bulkDownloadStatements("merged")}
                >
                  <FileText className="h-3 w-3" /> Statements PDF
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => bulkDownloadStatements("zip")}
                >
                  <Download className="h-3 w-3" /> Statements ZIP
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => bulkDownloadCerts("merged")}
                >
                  <Award className="h-3 w-3" /> Certificates PDF
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => bulkDownloadCerts("zip")}
                >
                  <Award className="h-3 w-3" /> Certificates ZIP
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => issueCertificates(Array.from(selected))}
                >
                  <Award className="h-3 w-3" /> Issue certificates
                </Button>
                <Button
                  variant="outline" size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => releaseCertificates(Array.from(selected))}
                >
                  <Send className="h-3 w-3" /> Send certificates
                </Button>
                <Button
                  size="sm" className="h-7 text-xs gap-1"
                  disabled={selected.size === 0 || sendingBulk}
                  onClick={() => setSendDialog({ memberIds: Array.from(selected) })}
                >
                  <Send className="h-3 w-3" /> Preview & Send…
                </Button>


              </div>
            )}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {isAdmin && <TableHead className="w-8"></TableHead>}
                    <TableHead className="whitespace-nowrap">Position</TableHead>
                    <TableHead>Member</TableHead>
                    {subjects.map(s => <TableHead key={s.id} className="text-center text-xs">{s.name}</TableHead>)}
                    <TableHead className="text-center">Total</TableHead>
                    <TableHead className="text-center">%</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...members]
                    .sort((a, b) => (positionByMember.get(a.id) ?? 9999) - (positionByMember.get(b.id) ?? 9999))
                    .map(m => (
                    <TableRow key={m.id}>
                      {isAdmin && (
                        <TableCell className="w-8">
                          {m.subjectsTaken === subjects.length && (
                            <Checkbox
                              checked={selected.has(m.id)}
                              onCheckedChange={() => toggleSelect(m.id)}
                              disabled={sendingBulk}
                            />
                          )}
                        </TableCell>
                      )}
                      <TableCell><PositionBadge pos={positionByMember.get(m.id)} /></TableCell>
                      <TableCell className="text-sm font-medium">{m.name}</TableCell>
                      {subjects.map(s => {
                        const sub = m.subjects[s.id];
                        const subClassifications = (s.grade_classifications && s.grade_classifications.length > 0) ? s.grade_classifications : classifications;
                        const subPct = sub && sub.total_points > 0 ? (sub.score / sub.total_points) * 100 : 0;
                        const subGrade = sub ? getGradeClassification(subPct, subClassifications) : null;
                        return (
                          <TableCell key={s.id} className="text-center text-xs">
                            {sub ? `${sub.score}/${sub.total_points}` : "-"}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-center text-sm font-semibold">{m.totalScore}/{m.totalPoints}</TableCell>
                      <TableCell className="text-center text-sm">{Math.round(m.percentage)}%</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          {m.subjectsTaken < subjects.length ? (
                            <Badge variant="outline" className="text-[10px]">{m.subjectsTaken}/{subjects.length}</Badge>
                          ) : (
                            <Badge variant={m.passed ? "default" : "destructive"} className="text-[10px]">
                              {m.grade}
                            </Badge>
                          )}
                          {m.subjectsTaken === subjects.length && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px] px-1.5 gap-0.5"
                              onClick={() => setStatementMember({ id: m.id, name: m.name, subjects: m.subjects })}
                            >
                              <FileText className="h-3 w-3" /> Statement
                            </Button>
                          )}
                          {isAdmin && m.subjectsTaken === subjects.length && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px] px-1.5 gap-0.5"
                              disabled={sendingBulk}
                              onClick={() => setSendDialog({ memberIds: [m.id] })}
                              title="Preview & send statement / certificate"
                            >
                              <Send className="h-3 w-3" /> Send…
                            </Button>
                          )}
                          {subjects.map(s => {
                            const sub = m.subjects[s.id];
                            if (!sub) return null;
                            const subPct = sub.total_points > 0 ? (sub.score / sub.total_points) * 100 : 0;
                            const subPassMark = s.pass_mark_percentage ?? 50;
                            if (subPct >= subPassMark) return null;
                            const hasRetake = attempts.some(a => a.member_id === m.id && a.subject_id === s.id && a.retake_allowed === true);
                            if (hasRetake) return (
                              <Badge key={s.id} variant="outline" className="text-[9px] border-accent text-accent-foreground">↻ {s.name}</Badge>
                            );
                            return (
                              <Button
                                key={s.id}
                                variant="ghost"
                                size="sm"
                                className="h-6 text-[10px] px-1.5 gap-0.5"
                                onClick={() => allowRetakeMutation.mutate({ memberId: m.id, subjectId: s.id })}
                                disabled={allowRetakeMutation.isPending}
                              >
                                <RotateCcw className="h-3 w-3" /> Retake {s.name}
                              </Button>
                            );
                          })}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px] px-1.5 gap-0.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => setDeleteMember({ id: m.id, name: m.name, hasCert: m.passed && m.subjectsTaken === subjects.length })}
                              title="Delete this member's course result"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>

    {statementMember && (
      <StatementOfResult
        open={!!statementMember}
        onOpenChange={(v) => { if (!v) setStatementMember(null); }}
        member={statementMember}
        course={course}
        subjects={subjects}
        memberSubjects={statementMember.subjects}
      />
    )}
    {deleteMember && (
      <DangerConfirmDialog
        open={!!deleteMember}
        onOpenChange={(v) => { if (!v) setDeleteMember(null); }}
        title="Delete course result"
        entityName={deleteMember.name}
        confirmText={deleteMember.name}
        impacts={[
          `All exam attempts for ${deleteMember.name} in ${course.name} will be permanently deleted.`,
          deleteMember.hasCert
            ? "Any issued certificate for this course will be revoked."
            : "Any certificate record for this course will be removed if present.",
          "This cannot be undone.",
        ]}
        confirmLabel="Delete result"
        isPending={deleteResultMutation.isPending}
        onConfirm={() => deleteResultMutation.mutateAsync({ memberId: deleteMember.id })}
      />
    )}
    {sendDialog && (
      <SendResultsDialog
        open={!!sendDialog}
        onOpenChange={(v) => { if (!v) setSendDialog(null); }}
        course={course}
        subjects={subjects}
        members={members
          .filter((m) => sendDialog.memberIds.includes(m.id))
          .map((m) => ({ id: m.id, name: m.name, passed: m.passed, subjects: m.subjects }))}
        onSent={() => { clearSelection(); setSendDialog(null); }}
      />
    )}
    <MessageFilteredMembersDialog
      open={!!msgTargets}
      onOpenChange={(v) => { if (!v) setMsgTargets(null); }}
      members={msgTargets || []}
      source="bible_school_results"
      audienceLabel={`Results - ${course.name}`}
      filterContext={{ course: course.name }}
    />
    </>
  );
}
