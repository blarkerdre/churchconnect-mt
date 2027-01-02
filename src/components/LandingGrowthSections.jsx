import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ArrowRight, Download, WifiOff, Trophy, FolderOpen, Check, Medal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { formatPlanPrice } from "@/lib/personal-notes";

export default function LandingGrowthSections() {
  const { data: plan } = useQuery({
    queryKey: ["personal-notes-plan"],
    queryFn: async () => {
      const { data, error } = await supabase.from("personal_notes_plan").select("is_enabled, amount_minor, currency, billing_interval, trial_days").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return <>
    <section aria-labelledby="preview-title" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="grid items-center gap-8 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">A clearer Sunday. A connected week.</p>
          <h2 id="preview-title" className="mt-3 font-display text-3xl font-bold sm:text-4xl">See what organised ministry can look like</h2>
          <p className="mt-4 text-muted-foreground">Keep attendance, assigned follow-ups and ministry plans together, instead of juggling separate lists.</p>
          <Button variant="outline" className="mt-6" asChild><Link to="/onboard">Set up your church <ArrowRight className="h-4 w-4" /></Link></Button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary p-4 text-primary-foreground"><span className="font-display font-semibold">ChurchConnect overview</span><span className="rounded-full border border-primary-foreground/30 px-2 py-1 text-xs">Illustrative preview</span></div>
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-3 gap-2">{[["Attendance", "128"], ["Follow-ups", "12"], ["Events", "3"]].map(([title, value]) => <div key={title} className="rounded-lg border border-border bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{title}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}</div>
            <div className="rounded-lg border border-border p-4"><p className="text-sm font-semibold">This week's ministry plan</p><ul className="mt-3 space-y-3 text-sm">{["Welcome and support first-time visitors", "Assign follow-ups to your care team", "Prepare the next service roster"].map(text => <li key={text} className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />{text}</li>)}</ul></div>
            <p className="text-xs text-muted-foreground">Sample figures only - not real church or member records.</p>
          </div>
        </div>
      </div>
    </section>
    <section aria-labelledby="personal-title" className="border-y border-border bg-secondary/50 px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">For your own faith journey</p>
          <h2 id="personal-title" className="mt-3 font-display text-3xl font-bold sm:text-4xl">Your notes. Your reading. Your daily rhythm.</h2>
          <p className="mt-4 text-muted-foreground">No church membership needed. Keep sermon notes, follow a Bible reading plan and test your knowledge with daily KJV Bible Trivia.</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">{[[FolderOpen, "Organise notes in folders"], [WifiOff, "Read and write notes offline"], [BookOpen, "Choose a Bible reading plan"], [Trophy, "Daily Bible Trivia and practice"], [Medal, "7, 30 and 100-day streak badges"], [Download, "Install on your home screen"]].map(([Icon, text]) => <li key={text} className="flex items-center gap-2 text-sm"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />{text}</li>)}</ul>
          <p className="mt-4 text-sm text-muted-foreground">Keep your progress personal, or join the optional nickname scoreboard for weekly and all-time points. It shows nicknames and points to others who join, never your notes or email. Badges and points have no cash or token value.</p>
          <p className="mt-3 text-sm text-muted-foreground">Join a church on ChurchConnect later and keep your notes with the same account. Offline notes need an initial connected visit; reading plans, Bible Trivia, the scoreboard, deletes and folder changes need internet.</p>
          <div className="mt-5 min-h-[3rem] text-sm">
            {plan?.is_enabled ? <><p className="font-semibold">{plan.trial_days > 0 ? `${plan.trial_days}-day free trial, then ${formatPlanPrice(plan)}` : formatPlanPrice(plan)}</p><p className="text-muted-foreground">{plan.trial_days > 0 ? "No card needed for the trial. Subscribe when you are ready." : "Choose your subscription after confirming your email."}</p></> : <p className="text-muted-foreground">Check the dedicated sign-up page for current availability and plan details.</p>}
          </div>
          <Button className="mt-4" asChild><Link to="/notes"><BookOpen className="h-4 w-4" />Explore Personal Sermon Notes <ArrowRight className="h-4 w-4" /></Link></Button>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-lg sm:p-8">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>My Sermon Notes</span><span>Illustrative preview</span></div>
          <div className="mt-5 flex items-center gap-2 text-sm text-primary"><FolderOpen className="h-4 w-4" />Sunday sermons</div>
          <h3 className="mt-4 font-display text-2xl font-bold">Living by faith</h3>
          <p className="mt-2 text-sm text-muted-foreground">Scripture: Hebrews 11:1</p>
          <div className="mt-5 space-y-4 border-l-2 border-accent pl-4 text-sm leading-relaxed"><p>Faith shapes how we respond, even before we see the answer.</p><p className="font-semibold">My reflection</p><p>What is one step of faith I can take this week?</p></div>
          <div className="mt-6 space-y-3 rounded-lg bg-muted p-4"><p className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4 text-primary" />A little scripture, every day</p><p className="text-sm text-muted-foreground">Choose a shorter plan or The whole Bible in a year, covering all 66 books from Genesis to Revelation in 365 readings. Read the day's passage, then answer two quick questions to tick it off.</p><p className="flex items-center gap-2 text-sm font-semibold"><Medal className="h-4 w-4 shrink-0 text-primary" />Celebrate consistency</p><p className="text-sm text-muted-foreground">Reading and Bible Trivia streak badges at 7, 30 and 100 days. Five daily quiz questions and unlimited practice.</p></div>
          <p className="mt-4 text-xs text-muted-foreground">Example note - not a user's private content.</p>
        </div>
      </div>
    </section>
  </>;
}

export function LandingFAQ() {
  return <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-3xl scroll-mt-24 px-4 py-12 sm:px-6 sm:py-16">
    <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-primary">Before you get started</p>
    <h2 id="faq-title" className="mt-3 text-center font-display text-3xl font-bold">Your questions, answered</h2>
    <Accordion type="single" collapsible className="mt-7">
      <AccordionItem value="cost"><AccordionTrigger>How much does it cost?</AccordionTrigger><AccordionContent>Personal Sermon Notes displays its current price and any free trial on the <Link to="/notes" className="text-primary underline">dedicated sign-up page</Link>. For church plans and setup questions, contact <a href="mailto:info@domifortsolutions.com" className="break-all text-primary underline">info@domifortsolutions.com</a>.</AccordionContent></AccordionItem>
      <AccordionItem value="personal"><AccordionTrigger>Do I need to belong to a church?</AccordionTrigger><AccordionContent>No. Personal Sermon Notes is available with a personal plan, including Bible reading plans, daily Bible Trivia, streak badges and an optional nickname scoreboard. If you later join a church on ChurchConnect using the same account, your notes stay with you. An existing personal subscription is not automatically cancelled.</AccordionContent></AccordionItem>
      <AccordionItem value="reading"><AccordionTrigger>Which Bible reading plans can I choose?</AccordionTrigger><AccordionContent>Choose Proverbs in a month, the Gospels in 30 days, Psalms in 50 days, the New Testament in 90 days or The whole Bible in a year. The whole-Bible plan covers all 66 books from Genesis to Revelation in 365 readings of three or four chapters. Start any day and read at your own pace. Read the day's KJV passage, then answer two quick questions about it to tick it off while your access is active. Reading and Bible Trivia have separate badges for 7, 30 and 100 days in a row. Your saved reading progress and past quiz scores stay readable if your access lapses.</AccordionContent></AccordionItem>
      <AccordionItem value="scoreboard"><AccordionTrigger>Is the scoreboard optional?</AccordionTrigger><AccordionContent>Yes. You stay off it unless you join with a nickname, and you can leave at any time. Only people who join can view the weekly and all-time scoreboard. It displays nicknames and points, never your notes or email, and stays separate from church leaderboards. Points come from daily Bible Trivia and days with a reading ticked; there are no cash or redeemable token rewards.</AccordionContent></AccordionItem>
      <AccordionItem value="offline"><AccordionTrigger>Can I use my notes without internet?</AccordionTrigger><AccordionContent>Yes. Open your notes once while connected, then read, add and edit offline while your access is valid. Changes sync when you reconnect. Bible reading plans, Bible Trivia, the scoreboard, deleting notes and changing folders need internet. Home-screen installation is available on supported browsers, with iPhone instructions in the app.</AccordionContent></AccordionItem>
      <AccordionItem value="privacy"><AccordionTrigger>How can I review privacy and UK data storage information?</AccordionTrigger><AccordionContent>Read our <Link to="/trust" className="text-primary underline">Trust & Privacy page</Link> for our published UK data-storage information, access controls and data responsibilities. Each church manages its own members and permissions.</AccordionContent></AccordionItem>
      <AccordionItem value="import"><AccordionTrigger>Can we bring our existing member list?</AccordionTrigger><AccordionContent>Church administrators can import member records using the import option in Members. Review the required format before uploading your spreadsheet, or contact DomiFort Solutions for help with setup.</AccordionContent></AccordionItem>
      <AccordionItem value="help"><AccordionTrigger>Can someone help our church get started?</AccordionTrigger><AccordionContent><a href="https://domifortsolutions.com/book" target="_blank" rel="noopener noreferrer" className="text-primary underline">Book a walkthrough with DomiFort Solutions<span className="sr-only"> (opens in a new tab)</span></a> to discuss the tools your church needs. You can also email <a href="mailto:info@domifortsolutions.com?subject=ChurchConnect%20demo%20request" className="break-all text-primary underline">DomiFort Solutions</a>.</AccordionContent></AccordionItem>
    </Accordion>
  </section>;
}
