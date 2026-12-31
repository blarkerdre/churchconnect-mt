import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import TrustpilotReviews from "@/components/reviews/TrustpilotReviews";
import TrustpilotBadge from "@/components/reviews/TrustpilotBadge";
import LandingGrowthSections, { LandingFAQ } from "@/components/LandingGrowthSections";
import ShareLinkDialog from "@/components/shared/ShareLinkDialog";
import { churchRecommendation } from "@/lib/growth-share";
import {
  Users, CalendarCheck, Calendar, UserCheck, Heart, MessageSquare,
  BarChart3, Bus, GraduationCap, ArrowRight, Home, BookOpen, Baby,
} from "lucide-react";

const logo = "/lovable-uploads/church-connect-logo-small.webp";
const features = [
  { icon: Users, title: "Member Management", desc: "Keep profiles, photos, contact details and spiritual growth milestones together." },
  { icon: CalendarCheck, title: "Attendance & Engagement", desc: "Record attendance for services and ministry teams, and spot patterns that need attention." },
  { icon: Calendar, title: "Events & Ministry Teams", desc: "Plan church events, coordinate unit tasks and service rosters, and keep people informed." },
  { icon: UserCheck, title: "Follow-ups", desc: "Support first-timers and absentees with assigned care, progress tracking, and bell, email and text alerts." },
  { icon: Heart, title: "Pastoral Care", desc: "Manage care cases, life events and pastor appointments, with QR booking for members and guests." },
  { icon: MessageSquare, title: "Communications", desc: "Reach people through announcements, email, SMS, WhatsApp and calls. Preview messages before sending." },
  { icon: Baby, title: "Children Church", desc: "Manage secure drop-off and pickup with PINs, authorised adults and attendance records." },
  { icon: Home, title: "Home Cell Fellowship", desc: "Organise centres, leaders, members and meeting attendance for your home cell community." },
  { icon: GraduationCap, title: "Bible School & Training", desc: "Manage courses, applications, exams, results and certificates in one place." },
  { icon: Bus, title: "Transportation", desc: "Coordinate ride bookings, driver assignments and transport reports." },
  { icon: BarChart3, title: "Analytics & Reports", desc: "Understand attendance, membership and engagement through clear charts and ministry reports." },
  { icon: BookOpen, title: "Sermon Notes & Testimonies", desc: "Organise personal sermon notes in folders and record testimonies of what God has done." },
];
const steps = [
  { number: "01", title: "Set up your church", desc: "Start with your church details and branding to create a space for your community." },
  { number: "02", title: "Bring your people together", desc: "Invite your team, organise members and choose the tools your church needs." },
  { number: "03", title: "Focus on ministry", desc: "Coordinate care, communicate clearly and see how your community is growing." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-background focus:p-3 focus:text-foreground">Skip to content</a>
      <nav aria-label="Main navigation" className="sticky top-0 z-50 border-b border-border/60 bg-background/95 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="ChurchConnect home" className="flex items-center gap-2">
            <img src={logo} alt="" width="36" height="36" className="h-9 w-9 object-contain" />
            <span className="font-display text-lg font-bold text-primary">ChurchConnect</span>
          </Link>
          <div className="hidden items-center gap-6 lg:flex">
            <a href="#features" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Features</a>
            <a href="#how-it-works" className="text-sm text-muted-foreground transition-colors hover:text-foreground">How it works</a>
            <a href="#faq" className="text-sm text-muted-foreground transition-colors hover:text-foreground">FAQ</a>
            <Link to="/notes" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Personal Sermon Notes</Link>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-11 px-3" asChild><Link to="/auth">Sign In</Link></Button>
            <Button size="sm" className="hidden h-11 sm:inline-flex" asChild><Link to="/onboard">Get Started</Link></Button>
          </div>
        </div>
      </nav>

      <main id="main-content" tabIndex={-1}>
        <section aria-labelledby="landing-title" className="relative overflow-hidden bg-sidebar text-sidebar-foreground">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full border border-sidebar-primary/20" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-28 h-[32rem] w-[32rem] rounded-full border border-sidebar-primary/10" />
          <div className="relative mx-auto max-w-5xl px-4 py-12 text-center sm:px-6 sm:py-24">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-sidebar-primary">People. Care. Community.</p>
            <h1 id="landing-title" className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Less administration.<br /><span className="text-sidebar-primary">More time for ministry.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-sidebar-foreground/80 sm:text-lg">
              Bring your church together with one platform for members, attendance, pastoral care and communications - so your team can focus on people.
            </p>
            <div className="mx-auto mt-7 flex max-w-sm flex-col justify-center gap-3 sm:max-w-none sm:flex-row sm:flex-wrap">
              <Button size="lg" className="h-12 bg-accent text-base text-accent-foreground hover:bg-accent/90" asChild>
                <Link to="/onboard">Get Started Free <ArrowRight aria-hidden="true" /></Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 border-sidebar-primary/60 bg-transparent text-base text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground" asChild>
                <Link to="/notes"><BookOpen aria-hidden="true" /> Personal Sermon Notes</Link>
              </Button>
              <Button size="lg" variant="secondary" className="h-12 text-base" asChild><Link to="/auth">Sign In</Link></Button>
            </div>
            <a href="https://domifortsolutions.com/book" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-sidebar-foreground underline underline-offset-4">Book a demo <ArrowRight aria-hidden="true" className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span></a>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-sidebar-foreground/75">Not part of a church? Keep personal sermon notes, follow a Bible reading plan and enjoy daily Bible Trivia, streak badges and an optional nickname scoreboard with your own plan.</p>
            <div className="mt-6 flex min-h-12 justify-center"><TrustpilotBadge tone="light" className="max-w-full flex-wrap justify-center" /></div>
          </div>
        </section>

        <LandingGrowthSections />

        <section id="features" aria-labelledby="features-title" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Connected tools for your community</p>
            <h2 id="features-title" className="mt-3 font-display text-3xl font-bold sm:text-4xl">One place for church life</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">From Sunday services to everyday care, keep your ministry organised. Manage multiple churches while keeping each church’s people and records separate.</p>
            <p className="mt-3 text-sm"><Link to="/church-management-software-for-small-churches" className="font-medium text-primary underline underline-offset-4">Leading a small church? See how ChurchConnect fits</Link></p>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <article key={feature.title} className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md sm:p-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10"><feature.icon aria-hidden="true" className="h-5 w-5 text-primary" /></div>
                <h3 className="font-display text-lg font-semibold text-card-foreground">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-24 border-y border-border bg-secondary/50 px-4 py-12 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <h2 id="how-title" className="text-center font-display text-3xl font-bold sm:text-4xl">How it works</h2>
            <div className="mt-9 grid gap-8 md:grid-cols-3">
              {steps.map((step) => (
                <div key={step.number} className="flex gap-4 md:block">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-accent/50 bg-accent/15 font-display text-lg font-bold text-foreground">{step.number}</span>
                  <div><h3 className="font-display text-xl font-semibold md:mt-5">{step.title}</h3><p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{step.desc}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <TrustpilotReviews />

        <LandingFAQ />

        <section aria-labelledby="start-title" className="px-4 py-12 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-7xl rounded-2xl bg-sidebar px-5 py-10 text-center text-sidebar-foreground sm:px-12 sm:py-14">
            <h2 id="start-title" className="font-display text-3xl font-bold sm:text-4xl">Make more room for what matters.</h2>
            <p className="mx-auto mt-4 max-w-xl leading-relaxed text-sidebar-foreground/80">Give your team the tools to stay connected, care for people and serve your church together.</p>
            <div className="mt-7 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button size="lg" className="h-12 w-full bg-accent text-accent-foreground hover:bg-accent/90 sm:w-auto" asChild><Link to="/onboard">Get Started Free <ArrowRight aria-hidden="true" /></Link></Button>
              <Link to="/notes" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4 hover:text-sidebar-primary">Explore Personal Sermon Notes <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            </div>
          </div>
          <div className="mx-auto mt-6 flex max-w-7xl flex-col items-center justify-center gap-3 text-center sm:flex-row">
            <p className="text-sm text-muted-foreground">Know a church that could use a helping hand?</p>
            <ShareLinkDialog label="Recommend ChurchConnect" payload={churchRecommendation()} />
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card px-4 py-8 sm:px-6">
        <section aria-labelledby="contact-title" className="mx-auto mb-6 max-w-7xl border-b border-border pb-6 text-center">
          <h2 id="contact-title" className="font-display text-xl font-semibold">Contact & Support</h2>
          <p className="mt-2 text-sm text-muted-foreground">Get in touch with DomiFort Solutions for help with ChurchConnect.</p>
          <div className="mt-3 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-6">
            <a href="mailto:info@domifortsolutions.com" className="inline-flex min-h-11 max-w-full items-center break-all text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground">info@domifortsolutions.com</a>
            <a href="https://www.domifortsolutions.com" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center break-all text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground">www.domifortsolutions.com<span className="sr-only"> (opens in a new tab)</span></a>
            <Button variant="outline" asChild><a href="https://domifortsolutions.com/book" target="_blank" rel="noopener noreferrer">Book a demo <ArrowRight aria-hidden="true" className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span></a></Button>
          </div>
        </section>
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 lg:flex-row">
          <Link to="/" aria-label="ChurchConnect home" className="flex items-center gap-2"><img src={logo} alt="" width="28" height="28" loading="lazy" decoding="async" className="h-7 w-7 object-contain" /><span className="font-display text-sm font-bold text-primary">ChurchConnect</span></Link>
          <nav aria-label="Footer navigation" className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <a href="#features" className="inline-flex min-h-11 items-center hover:text-foreground">Features</a>
            <Link to="/notes" className="inline-flex min-h-11 items-center hover:text-foreground">Personal Sermon Notes</Link>
            <Link to="/church-management-software-for-small-churches" className="inline-flex min-h-11 items-center hover:text-foreground">For small churches</Link>
            <Link to="/auth" className="inline-flex min-h-11 items-center hover:text-foreground">Sign In</Link>
            <Link to="/trust" className="inline-flex min-h-11 items-center hover:text-foreground">Trust & Privacy</Link>
          </nav>
          <p className="text-center text-xs text-muted-foreground">© {new Date().getFullYear()} ChurchConnect. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
