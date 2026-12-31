import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Users, CalendarCheck, UserCheck, Heart, MessageSquare, BarChart3, Baby, Home, ArrowRight } from "lucide-react";

const logo = "/lovable-uploads/church-connect-logo-small.webp";
const TITLE = "Church Management Software for Small Churches | ChurchConnect";
const DESCRIPTION = "ChurchConnect gives small churches one place for members, attendance, follow-ups, pastoral care and communications. Start with the tools you need.";

const tools = [
  { icon: Users, title: "Know your members", desc: "Keep profiles, photos, contact details and spiritual growth milestones together, instead of spread across lists and notebooks." },
  { icon: CalendarCheck, title: "Record attendance", desc: "Record attendance for services and ministry teams, and spot patterns that need attention." },
  { icon: UserCheck, title: "Follow up first-timers", desc: "Assign care for first-timers and absentees, track progress, and alert the assigned person by bell, email and text." },
  { icon: Heart, title: "Care for people", desc: "Manage care cases, life events and pastor appointments, with QR booking for members and guests." },
  { icon: MessageSquare, title: "Keep everyone informed", desc: "Reach people through announcements, email, SMS, WhatsApp and calls, and preview messages before sending." },
  { icon: Baby, title: "Children Church", desc: "Manage secure drop-off and pickup with PINs, authorised adults and attendance records." },
  { icon: Home, title: "Home Cell Fellowship", desc: "Organise centres, leaders, members and meeting attendance for your home cell community." },
  { icon: BarChart3, title: "Clear reports", desc: "Understand attendance, membership and engagement through clear charts and ministry reports." },
];

const reasons = [
  { title: "Start with what you need", desc: "Choose the tools your church needs when you set up. The rest stay out of the way until you want them." },
  { title: "Share the work", desc: "Invite your team so leaders can record attendance, follow up and care for people without everything landing on one person." },
  { title: "Looked after responsibly", desc: "Church data is stored in the United Kingdom, and each church's people and records are kept separate." },
];

function setMeta(selector, value) {
  const el = document.head.querySelector(selector);
  if (!el) return () => {};
  const previous = el.getAttribute("content");
  el.setAttribute("content", value);
  return () => el.setAttribute("content", previous);
}

export default function SmallChurchSoftware() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = TITLE;
    const undo = [
      setMeta('meta[name="description"]', DESCRIPTION),
      setMeta('meta[property="og:title"]', TITLE),
      setMeta('meta[property="og:description"]', DESCRIPTION),
      setMeta('meta[name="twitter:title"]', TITLE),
      setMeta('meta[name="twitter:description"]', DESCRIPTION),
    ];
    return () => {
      document.title = previousTitle;
      undo.forEach((fn) => fn());
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-background focus:p-3 focus:text-foreground">Skip to content</a>
      <nav aria-label="Main navigation" className="sticky top-0 z-50 border-b border-border/60 bg-background/95 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="ChurchConnect home" className="flex items-center gap-2">
            <img src={logo} alt="" width="36" height="36" className="h-9 w-9 object-contain" />
            <span className="font-display text-lg font-bold text-primary">ChurchConnect</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-11 px-3" asChild><Link to="/auth">Sign In</Link></Button>
            <Button size="sm" className="hidden h-11 sm:inline-flex" asChild><Link to="/onboard">Get Started</Link></Button>
          </div>
        </div>
      </nav>

      <main id="main-content" tabIndex={-1}>
        <section aria-labelledby="small-church-title" className="bg-sidebar text-sidebar-foreground">
          <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-20">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-sidebar-primary">For small churches</p>
            <h1 id="small-church-title" className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Church management software for small churches
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-sidebar-foreground/80 sm:text-lg">
              ChurchConnect brings members, attendance, follow-ups, pastoral care and communications into one place - so a small team can spend less time on administration and more time with people.
            </p>
            <div className="mx-auto mt-7 flex max-w-sm flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
              <Button size="lg" className="h-12 bg-accent text-base text-accent-foreground hover:bg-accent/90" asChild>
                <Link to="/onboard">Get Started Free <ArrowRight aria-hidden="true" /></Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 border-sidebar-primary/60 bg-transparent text-base text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground" asChild>
                <a href="https://domifortsolutions.com/book" target="_blank" rel="noopener noreferrer">Book a demo<span className="sr-only"> (opens in a new tab)</span></a>
              </Button>
            </div>
          </div>
        </section>

        <section aria-labelledby="why-title" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <h2 id="why-title" className="text-center font-display text-3xl font-bold sm:text-4xl">Built to fit the way a small church works</h2>
          <div className="mt-9 grid gap-6 md:grid-cols-3">
            {reasons.map((reason) => (
              <div key={reason.title} className="rounded-xl border border-border bg-card p-5 sm:p-6">
                <h3 className="font-display text-xl font-semibold text-card-foreground">{reason.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{reason.desc}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Read more about how church data is handled on our <Link to="/trust" className="font-medium text-primary underline underline-offset-4">Trust & Privacy</Link> page.
          </p>
        </section>

        <section aria-labelledby="tools-title" className="border-y border-border bg-secondary/50 px-4 py-12 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-7xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 id="tools-title" className="font-display text-3xl font-bold sm:text-4xl">The tools small churches use most</h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">Everything below is part of ChurchConnect today. See the full list on the <Link to="/" className="font-medium text-primary underline underline-offset-4">home page</Link>.</p>
            </div>
            <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {tools.map((tool) => (
                <article key={tool.title} className="rounded-xl border border-border bg-card p-5">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10"><tool.icon aria-hidden="true" className="h-5 w-5 text-primary" /></div>
                  <h3 className="font-display text-lg font-semibold text-card-foreground">{tool.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{tool.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="next-title" className="px-4 py-12 sm:px-6 sm:py-16">
          <div className="mx-auto max-w-7xl rounded-2xl bg-sidebar px-5 py-10 text-center text-sidebar-foreground sm:px-12 sm:py-14">
            <h2 id="next-title" className="font-display text-3xl font-bold sm:text-4xl">See if ChurchConnect fits your church</h2>
            <p className="mx-auto mt-4 max-w-xl leading-relaxed text-sidebar-foreground/80">Set up your church and invite your team, or book a walkthrough with DomiFort Solutions first.</p>
            <div className="mt-7 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button size="lg" className="h-12 w-full bg-accent text-accent-foreground hover:bg-accent/90 sm:w-auto" asChild><Link to="/onboard">Get Started Free <ArrowRight aria-hidden="true" /></Link></Button>
              <a href="https://domifortsolutions.com/book" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4 hover:text-sidebar-primary">Book a demo <ArrowRight aria-hidden="true" className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span></a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 lg:flex-row">
          <Link to="/" aria-label="ChurchConnect home" className="flex items-center gap-2"><img src={logo} alt="" width="28" height="28" loading="lazy" decoding="async" className="h-7 w-7 object-contain" /><span className="font-display text-sm font-bold text-primary">ChurchConnect</span></Link>
          <nav aria-label="Footer navigation" className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <Link to="/" className="inline-flex min-h-11 items-center hover:text-foreground">Home</Link>
            <Link to="/notes" className="inline-flex min-h-11 items-center hover:text-foreground">Personal Sermon Notes</Link>
            <Link to="/trust" className="inline-flex min-h-11 items-center hover:text-foreground">Trust & Privacy</Link>
            <a href="mailto:info@domifortsolutions.com" className="inline-flex min-h-11 items-center hover:text-foreground">info@domifortsolutions.com</a>
          </nav>
          <p className="text-center text-xs text-muted-foreground">© {new Date().getFullYear()} ChurchConnect. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
