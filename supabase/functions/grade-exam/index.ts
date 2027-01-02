import { createClient } from "npm:@supabase/supabase-js@2";
import { sendRawManagedEmail } from "../_shared/managed-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify the caller's JWT
    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await anonClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { member_id, subject_id, training_type, answers, tenant_id } = await req.json();

    if (!member_id || !training_type || !answers || typeof answers !== "object") {
      return new Response(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Verify the caller owns this member record
    const { data: member } = await adminClient
      .from("members")
      .select("id, user_id, tenant_id, email, first_name, last_name")
      .eq("id", member_id)
      .single();

    if (!member || member.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Not authorized for this member" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify tenant access
    const { data: tenantAccess } = await adminClient
      .from("tenant_memberships")
      .select("id")
      .eq("user_id", user.id)
      .eq("tenant_id", member.tenant_id)
      .maybeSingle();

    if (!tenantAccess) {
      return new Response(JSON.stringify({ error: "No tenant access" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Nobody earns a result from an exam whose questions, answers, points or
    // pass mark they set up or changed themselves.
    {
      let changedQ = adminClient
        .from("exam_marking_changes")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", member.tenant_id)
        .eq("changed_by", user.id);
      changedQ = subject_id
        ? changedQ.eq("subject_id", subject_id)
        : changedQ.is("subject_id", null).eq("training_type", String(training_type));
      const { count: ownChanges, error: changeErr } = await changedQ;
      if (changeErr) throw changeErr;
      if ((ownChanges || 0) > 0) {
        return new Response(JSON.stringify({ error: "You set up or changed the questions, answers or pass mark for this exam, so you can't take it on your own account. Ask another administrator to record your result." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Fetch questions (without correct_answer) and answer keys separately.
    // correct_answer column is access-restricted; the answer key lives in
    // exam_question_answers and is only readable via service role / admins.
    let questionsQuery = adminClient
      .from("exam_questions")
      .select("id, training_type, subject_id, question_text, question_type, option_a, option_b, option_c, option_d, answer_count, points, sort_order, created_at, tenant_id")
      .eq("tenant_id", member.tenant_id);
    // NOTE: correct_answer column was removed from exam_questions; answer keys are loaded from exam_question_answers below.
    if (subject_id) {
      questionsQuery = questionsQuery.eq("subject_id", subject_id);
    } else {
      questionsQuery = questionsQuery.eq("training_type", training_type);
    }
    const { data: questions, error: qErr } = await questionsQuery.order("sort_order").order("created_at");
    if (qErr) throw qErr;
    if (!questions || questions.length === 0) {
      return new Response(JSON.stringify({ error: "No questions found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Load correct answers from the protected answer-key table
    const questionIds = questions.map((q: any) => q.id);
    const { data: answerRowsData, error: aErr } = await adminClient
      .from("exam_question_answers")
      .select("question_id, correct_answer")
      .in("question_id", questionIds);
    if (aErr) throw aErr;
    const answerKeyMap: Record<string, string> = {};
    (answerRowsData || []).forEach((r: any) => {
      answerKeyMap[r.question_id] = r.correct_answer;
    });
    // Attach correct_answer onto each question for the grading loop below
    questions.forEach((q: any) => {
      q.correct_answer = answerKeyMap[q.id] ?? null;
    });

    // Get pass threshold and email flags
    let passThreshold = 50;
    let sendResultEmail = true;
    let sendCertificateEmail = true;
    let subjectRow: any = null;
    if (subject_id) {
      const { data: subj } = await adminClient
        .from("exam_subjects")
        .select("id, name, code, description, pass_mark_percentage, time_limit_minutes, course_id, session_id, lecturer_id, is_open, grade_classifications")
        .eq("id", subject_id)
        .maybeSingle();
      subjectRow = subj;
      if (subj) passThreshold = subj.pass_mark_percentage;
      if (subj && subj.is_open === false) {
        return new Response(JSON.stringify({ error: "This exam is currently closed." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Fetch email flags from the course
      if (subj?.course_id) {
        const { data: courseFlags } = await adminClient
          .from("exam_titles")
          .select("send_result_email, send_certificate_email, exams_open")
          .eq("id", subj.course_id)
          .maybeSingle();
        if (courseFlags) {
          sendResultEmail = courseFlags.send_result_email !== false;
          sendCertificateEmail = courseFlags.send_certificate_email !== false;
          if (courseFlags.exams_open === false) {
            return new Response(JSON.stringify({ error: "Exams for this course are currently closed." }), {
              status: 403,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      }
    } else {
      const { data: course } = await adminClient
        .from("exam_titles")
        .select("pass_mark_percentage, send_result_email, send_certificate_email")
        .eq("name", training_type)
        .maybeSingle();
      if (course) {
        passThreshold = course.pass_mark_percentage;
        sendResultEmail = course.send_result_email !== false;
        sendCertificateEmail = course.send_certificate_email !== false;
      }
    }

    // Grade
    const totalPoints = questions.reduce((s: number, q: any) => s + q.points, 0);
    let score = 0;
    const answerRows = questions.map((q: any) => {
      const qType = q.question_type || "multiple_choice";
      const selected = answers[q.id] || null;
      let isCorrect = false;
      if (qType === "multiple_choice") {
        isCorrect = selected === q.correct_answer;
      } else if (qType === "fill_in_gap") {
        isCorrect = selected && q.correct_answer &&
          selected.trim().toLowerCase() === q.correct_answer.trim().toLowerCase();
      } else if (qType === "drag_and_drop") {
        isCorrect = selected === q.correct_answer;
      }
      if (isCorrect) score += q.points;
      return {
        question_id: q.id,
        selected_answer: selected,
        is_correct: isCorrect,
      };
    });

    const percentage = totalPoints > 0 ? (score / totalPoints) * 100 : 0;
    const passed = percentage >= passThreshold;

    // Freeze the syllabus as it stood at submission time so later edits to the
    // subject/questions (e.g. for a new edition) never rewrite history.
    let lecturerName: string | null = null;
    if (subjectRow?.lecturer_id) {
      const { data: lec } = await adminClient
        .from("lecturers")
        .select("name")
        .eq("id", subjectRow.lecturer_id)
        .maybeSingle();
      lecturerName = lec?.name ?? null;
    }
    const subjectSnapshot = subjectRow
      ? {
          id: subjectRow.id,
          name: subjectRow.name,
          code: subjectRow.code ?? null,
          description: subjectRow.description ?? null,
          pass_mark_percentage: subjectRow.pass_mark_percentage ?? null,
          time_limit_minutes: subjectRow.time_limit_minutes ?? null,
          session_id: subjectRow.session_id ?? null,
          lecturer_id: subjectRow.lecturer_id ?? null,
          lecturer_name: lecturerName,
          grade_classifications: subjectRow.grade_classifications ?? null,
          captured_at: new Date().toISOString(),
        }
      : null;

    // Insert attempt
    const { data: attempt, error: attemptErr } = await adminClient
      .from("exam_attempts")
      .insert({
        member_id,
        training_type,
        subject_id: subject_id || null,
        session_id: subjectRow?.session_id ?? null,
        subject_snapshot: subjectSnapshot,
        completed_at: new Date().toISOString(),
        score,
        total_points: totalPoints,
        passed,
        tenant_id: member.tenant_id,
      })
      .select("id")
      .single();
    if (attemptErr) throw attemptErr;

    // Insert answers, each carrying a frozen copy of the question it answered
    const questionById: Record<string, any> = {};
    questions.forEach((q: any) => { questionById[q.id] = q; });
    const answersPayload = answerRows.map((a: any) => {
      const q = questionById[a.question_id] || {};
      return {
        ...a,
        attempt_id: attempt.id,
        tenant_id: member.tenant_id,
        question_snapshot: {
          id: q.id ?? a.question_id,
          question_text: q.question_text ?? null,
          question_type: q.question_type ?? null,
          option_a: q.option_a ?? null,
          option_b: q.option_b ?? null,
          option_c: q.option_c ?? null,
          option_d: q.option_d ?? null,
          answer_count: q.answer_count ?? null,
          points: q.points ?? null,
          correct_answer: q.correct_answer ?? null,
          captured_at: new Date().toISOString(),
        },
      };
    });
    const { error: ansErr } = await adminClient.from("exam_answers").insert(answersPayload);
    if (ansErr) throw ansErr;

    // Course completion check / certificate issuance
    if (subject_id) {
      await checkCourseCompletion(adminClient, member_id, training_type, member.tenant_id, sendCertificateEmail, subjectRow?.session_id ?? null);

    } else if (passed) {
      await issueCertificate(supabaseUrl, serviceKey, member_id, training_type, attempt.id, member.tenant_id, adminClient, sendCertificateEmail);
    }

    // Send result statement email (if enabled)
    if (sendResultEmail) {
      // Results go only to the student's own confirmed sign-in address, never
      // to the address typed on the member record.
      await sendResultEmail_fn(adminClient, { ...member, email: user.email_confirmed_at ? (user.email || "") : "" }, {
        subjectName: subject_id
          ? questions[0]?.subject_id ? (await adminClient.from("exam_subjects").select("name").eq("id", subject_id).single()).data?.name || training_type : training_type
          : training_type,
        score,
        totalPoints,
        percentage: Math.round(percentage * 100) / 100,
        passed,
        passThreshold,
        tenantId: member.tenant_id,
      });
    }

    // SECURITY: Do NOT return correct_answer values to the client.
    // Returning the answer key enables cheating on retakes.
    return new Response(
      JSON.stringify({
        score,
        totalPoints,
        percentage: Math.round(percentage * 100) / 100,
        passed,
        passThreshold,
        answerRows: answerRows.map((a: any) => ({
          question_id: a.question_id,
          selected_answer: a.selected_answer,
          is_correct: a.is_correct,
        })),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("grade-exam error:", err);
    return new Response(JSON.stringify({ error: "An unexpected error occurred" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function checkCourseCompletion(adminClient: any, memberId: string, courseName: string, tenantId: string, sendCertificateEmail: boolean, sessionId: string | null = null) {
  try {
    const { data: course } = await adminClient
      .from("exam_titles")
      .select("id, pass_mark_percentage")
      .eq("name", courseName)
      .maybeSingle();
    if (!course) return;

    // Only this edition's subjects count toward completion.
    let subjectsQuery = adminClient
      .from("exam_subjects")
      .select("id")
      .eq("course_id", course.id)
      .eq("is_active", true);
    subjectsQuery = sessionId ? subjectsQuery.eq("session_id", sessionId) : subjectsQuery.is("session_id", null);
    const { data: subjects } = await subjectsQuery;
    if (!subjects || subjects.length === 0) return;


    const subjectIds = subjects.map((s: any) => s.id);
    const { data: attempts } = await adminClient
      .from("exam_attempts")
      .select("subject_id, score, total_points")
      .eq("member_id", memberId)
      .in("subject_id", subjectIds);
    if (!attempts) return;

    const bestBySubject: Record<string, any> = {};
    attempts.forEach((a: any) => {
      if (!a.subject_id) return;
      const pct = a.total_points > 0 ? a.score / a.total_points : 0;
      if (!bestBySubject[a.subject_id] || pct > (bestBySubject[a.subject_id].score / bestBySubject[a.subject_id].total_points)) {
        bestBySubject[a.subject_id] = a;
      }
    });

    if (Object.keys(bestBySubject).length < subjectIds.length) return;

    const totalScore = Object.values(bestBySubject).reduce((s: number, a: any) => s + (a.score || 0), 0);
    const totalPoints = Object.values(bestBySubject).reduce((s: number, a: any) => s + (a.total_points || 0), 0);
    const aggregatePct = totalPoints > 0 ? (totalScore / totalPoints) * 100 : 0;

    if (aggregatePct >= course.pass_mark_percentage) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      try {
        await fetch(`${supabaseUrl}/functions/v1/issue-certificate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({ member_id: memberId, training_type: courseName, tenant_id: tenantId, send_certificate_email: sendCertificateEmail }),
        });
      } catch (e) {
        console.error("Certificate issuance failed:", e);
      }
    }
  } catch (e) {
    console.error("Course completion check failed:", e);
  }
}

async function issueCertificate(
  supabaseUrl: string, serviceKey: string,
  memberId: string, trainingType: string, attemptId: string, tenantId: string,
  adminClient: any, sendCertificateEmail: boolean
) {
  try {
    const resp = await fetch(`${supabaseUrl}/functions/v1/issue-certificate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ member_id: memberId, training_type: trainingType, tenant_id: tenantId, send_certificate_email: sendCertificateEmail }),
    });
    const certData = await resp.json();
    if (certData?.success) {
      await adminClient.from("exam_attempts").update({ certificate_issued: true }).eq("id", attemptId);
    }
  } catch (e) {
    console.error("Certificate generation failed:", e);
  }
}

async function sendResultEmail_fn(
  adminClient: any,
  member: { email?: string; first_name?: string; last_name?: string; tenant_id?: string },
  result: { subjectName: string; score: number; totalPoints: number; percentage: number; passed: boolean; passThreshold: number; tenantId: string }
) {
  if (!member.email) return;

  const ROOT_DOMAIN = "app.churchmanagementsuite.org";
  const SENDER_DOMAIN = "notify.app.churchmanagementsuite.org";

  try {
    // Get tenant info for sender name
    let senderName = "mychurchconnect";
    let tenantSiteUrl = `https://${ROOT_DOMAIN}`;
    if (result.tenantId) {
      const { data: t } = await adminClient
        .from("tenants")
        .select("name, slug, settings")
        .eq("id", result.tenantId)
        .single();
      if (t) {
        const s = t.settings as Record<string, unknown> | null;
        senderName = (s?.email_sender_name as string) || t.name || senderName;
        if (t.slug) tenantSiteUrl = `https://${ROOT_DOMAIN}/t/${t.slug}`;
      }
    }

    const escHtml = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const memberName = `${member.first_name || ""} ${member.last_name || ""}`.trim() || "Student";
    const statusColor = result.passed ? "#38a169" : "#e53e3e";
    const statusText = result.passed ? "PASSED" : "NOT YET PASSED";
    const safeMemberName = escHtml(memberName);
    const safeSubject = escHtml(result.subjectName);
    const safeTenantUrl = escHtml(tenantSiteUrl);

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:560px;margin:0 auto;padding:20px 0 48px;">
  <div style="padding:24px 32px;background:#1a2d4d;border-radius:8px 8px 0 0;text-align:center;">
    <p style="color:#fff;font-size:20px;font-weight:700;margin:0;">Exam Result Statement</p>
  </div>
  <div style="padding:32px;background:#f8f9fa;">
    <h1 style="color:#1a2d4d;font-size:22px;font-weight:700;margin:0 0 20px;">Hello ${safeMemberName},</h1>
    <p style="color:#4a5568;font-size:15px;line-height:1.6;margin:0 0 16px;">
      Your exam for <strong>${safeSubject}</strong> has been graded. Here are your results:
    </p>
    <table style="width:100%;border-collapse:collapse;margin:20px 0;">
      <tr><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:600;background:#edf2f7;color:#1a2d4d;">Subject / Course</td><td style="padding:10px 16px;border:1px solid #e2e8f0;">${safeSubject}</td></tr>
      <tr><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:600;background:#edf2f7;color:#1a2d4d;">Score</td><td style="padding:10px 16px;border:1px solid #e2e8f0;">${result.score} / ${result.totalPoints}</td></tr>
      <tr><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:600;background:#edf2f7;color:#1a2d4d;">Percentage</td><td style="padding:10px 16px;border:1px solid #e2e8f0;">${result.percentage}%</td></tr>
      <tr><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:600;background:#edf2f7;color:#1a2d4d;">Pass Mark</td><td style="padding:10px 16px;border:1px solid #e2e8f0;">${result.passThreshold}%</td></tr>
      <tr><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:600;background:#edf2f7;color:#1a2d4d;">Status</td><td style="padding:10px 16px;border:1px solid #e2e8f0;font-weight:700;color:${statusColor};">${statusText}</td></tr>
    </table>
    <div style="text-align:center;margin:24px 0;">
      <a href="${safeTenantUrl}/auth" style="background:#1a2d4d;border-radius:6px;color:#fff;display:inline-block;font-size:15px;font-weight:600;padding:12px 32px;text-decoration:none;">View Full Results</a>
    </div>
    <p style="color:#4a5568;font-size:14px;line-height:1.6;margin:0;">
      ${result.passed ? "Congratulations on passing! Keep up the great work." : "Don&#39;t be discouraged - you can retake the exam when ready."}
    </p>
  </div>
  <hr style="border-color:#e2e8f0;margin:0;" />
  <div style="padding:24px 32px;text-align:center;">
    <p style="color:#a0aec0;font-size:12px;margin:0 0 4px;">Bible School - Exam Results</p>
  </div>
</div></body></html>`;


    const text = `Exam Result Statement\n\nHello ${memberName},\n\nYour exam for ${result.subjectName} has been graded.\n\nScore: ${result.score} / ${result.totalPoints} (${result.percentage}%)\nPass Mark: ${result.passThreshold}%\nStatus: ${statusText}\n\n${result.passed ? "Congratulations on passing!" : "You can retake the exam when ready."}\n\nView your results: ${tenantSiteUrl}/auth`;

    const messageId = crypto.randomUUID();

    await sendRawManagedEmail({
      supabase: adminClient,
      to: member.email.trim().toLowerCase(),
      subject: `Exam Result: ${result.subjectName} - ${statusText}`,
      html,
      text,
      label: "exam-result",
      idempotencyKey: messageId,
      tenantId: result.tenantId,
      messageId,
      fromName: senderName,
    });

    console.log("Result email sent", { subjectName: result.subjectName });
  } catch (e) {
    console.error("Result email failed:", e);
  }
}
