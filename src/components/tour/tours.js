// Declarative tour definitions. Each step targets an element via `[data-tour="…"]`.
// Steps without a visible target are skipped; never point at hidden or unavailable controls. Steps with `when: (ctx) => boolean`
// are filtered out for users who lack the relevant role.
//
// ctx keys available: { isAdmin, isTenantAdmin, isTenantOwner, isSuperAdmin,
//   isLeader, isUnitLeader, isWSFLeader, isReportsOfficer, hasMultipleTenants }

export const TOURS = {
  // ─── Dashboard / global overview ────────────────────────────────────────────
  "dashboard-v1": {
    title: "App overview",
    steps: [
      { selector: '[data-tour="dashboard-help"]', title: "Welcome to Church Management Suite", body: "Quick tour of the app. Use the Tour button to replay this guide, Next and Back to move, or Skip to close it." },
      { selector: '[data-tour="mobile-navigation"]', title: "Open navigation", body: "Tap this menu button to open the pages you have access to. Choose a page to switch sections." },
      { selector: '[data-tour="sidebar-nav"]', title: "Main navigation", body: "Use the navigation menu to switch modules - Members, Events, Attendance, Follow-ups, Communications and more. Only modules you have access to appear here." },
      { selector: '[data-tour="notification-bell"]', title: "Notifications", body: "Real-time alerts land here: announcements, follow-up assignments, pastoral care requests, check-in codes, and more." },
      { selector: '[data-tour="dashboard-feed"]', title: "Church feed", body: "The dashboard shows announcements, birthdays, upcoming events and recent activity across the church." },
      { selector: '[data-tour="tenant-switcher"]', title: "Switch churches", body: "If you belong to more than one church, switch between them here. Each switch is confirmed with your password.", when: (ctx) => ctx.hasMultipleTenants },
    ],
  },

  "my-profile-v1": {
    title: "My Profile walkthrough",
    steps: [
      { selector: '[data-tour="my-profile-help"]', title: "Your profile", body: "This is your personal space - keep your contact details, photo, and preferences up to date." },
      { selector: '[data-tour="profile-security"]', title: "Protect your account", body: "Set up or manage two-factor authentication in the security section." },
      { selector: '[data-tour="profile-details"]', title: "Details & photo", body: "Keep your contact details up to date. Click your displayed photo to enlarge it, or use the photo control to change it." },
      { selector: '[data-tour="my-certificates"]', feature: "/certificates", title: "Certificates", body: "Any training certificates issued to you appear here - download them any time." },
    ],
  },

  "members-v1": {
    title: "Members walkthrough",
    steps: [
      { selector: '[data-tour="members-help"]', title: "Members directory", body: "The full church directory. Search, filter, view profiles, and manage member records." },
      { selector: '[data-tour="members-add"]', title: "Add a member", body: "Register a new member here. Their profile carries through the rest of the app.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="members-import"]', title: "Bulk import", body: "Import multiple members from a spreadsheet - useful when migrating from another system.", when: (c) => c.isAdmin },
      { selector: '[data-tour="members-filters"]', title: "Filters & search", body: "Narrow by unit, status, or attendance state. Search matches name, email or phone." },
      { selector: '[data-tour="members-table"]', title: "Member list", body: "Click a row to open the full profile - contact details, status history, unit membership and permitted care information. Click a photo to enlarge it; admins re-enter their own password before changing a member photo." },
    ],
  },

  "events-v1": {
    title: "Events walkthrough",
    steps: [
      { selector: '[data-tour="events-help"]', title: "Events", body: "Schedule services, meetings, and special events. Members register, react, and receive reminders." },
      { selector: '[data-tour="events-create"]', title: "Create an event", body: "Set title, date, delivery mode (in-person / online / hybrid), audience scoping, and optional recurrence.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="events-list"]', title: "Event list", body: "Cards show upcoming events. Click one for details, registrations, and reactions." },
    ],
  },

  "church-unit-v1": {
    title: "Church Unit walkthrough",
    steps: [
      { selector: '[data-tour="church-unit-help"]', title: "Your unit", body: "This is your church unit's workspace - members, meetings, and communication scoped to your team." },
      { selector: '[data-tour="unit-attendance"]', feature: "/attendance", title: "Meetings & attendance", body: "Choose this tab to manage unit meetings and attendance. Select a meeting to see its register." },
      { selector: '[data-tour="unit-tasks"]', feature: "/unit-tasks", title: "Unit tasks", body: "Choose this tab to see your assignments and the tasks you are permitted to manage." },
    ],
  },

  "attendance-v1": {
    title: "Attendance walkthrough",
    steps: [
      { selector: '[data-tour="attendance-help"]', title: "Unit attendance", body: "Track attendance at unit meetings. Sessions capture who came, plus demographics." },
      { selector: '[data-tour="attendance-create"]', title: "New session", body: "Create a session for a meeting - set the date, unit, and topic.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="attendance-checkin"]', title: "Meeting registers", body: "Select a meeting to open its attendance register. On phones the register opens separately. Members can check themselves in from the dashboard while the meeting is open." },
    ],
  },

  "church-attendance-v1": {
    title: "Church Attendance walkthrough",
    steps: [
      { selector: '[data-tour="church-attendance-help"]', title: "Sunday attendance", body: "Log Sunday service attendance with demographic breakdown." },
      { selector: '[data-tour="ca-new-report"]', title: "New report", body: "Enter the head-count and demographic split for a service.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="ca-trends"]', title: "Trends", body: "Visualise attendance trends over time to spot growth or dips." },
    ],
  },

  "followups-v1": {
    title: "Follow-ups walkthrough",
    steps: [
      { selector: '[data-tour="followups-help"]', title: "Follow-ups", body: "Track first-timers, new converts, and members needing a personal follow-up." },
      { selector: '[data-tour="followups-new"]', title: "Log a follow-up", body: "Record contact attempts, notes and outcomes. Preferred contact modes appear prominently." },
      { selector: '[data-tour="followups-record"]', title: "Follow-up details & alerts", body: "Open a record to review contacts, outcomes and permitted referral actions. Assignments, changes and overdue reminders can send in-app, email and text notices, subject to contact and sending limits." },
      { selector: '[data-tour="followups-report"]', title: "Follow-up report", body: "Review progress and outstanding follow-ups using the report controls.", when: (c) => c.isAdmin || c.isLeader },
    ],
  },

  "pastoral-care-v1": {
    title: "Pastoral Care walkthrough",
    steps: [
      { selector: '[data-tour="pastoral-care-help"]', title: "Pastoral care", body: "Prayer requests and pastoral needs are captured, assigned, and tracked here." },
      { selector: '[data-tour="pc-request"]', title: "New request", body: "Log a request on behalf of a member - it can convert to an active pastoral case." },
      { selector: '[data-tour="pc-cases"]', title: "Manage care cases", body: "Open a case for its history. Pastoral staff can manage status and assignments; private information is shown only to permitted people." },
      { selector: '[data-tour="pc-life-events"]', title: "Life events", body: "Submit and track life-event requests and their review stages here. Updates can send in-app, email and text notices." },
      { selector: '[data-tour="pc-appointments"]', title: "Pastor appointments", body: "Book an available video or in-person appointment. Pastors manage their times, and admins can provide a public booking QR code for guests. Confirmations and reminders can arrive by bell, email and text." },
    ],
  },

  "communications-v1": {
    title: "Communications walkthrough",
    steps: [
      { selector: '[data-tour="communications-help"]', title: "Communications", body: "Announcements, direct SMS/email/WhatsApp and message history all live here." },
      { selector: '[data-tour="comms-announcement"]', title: "Post an announcement", body: "Choose your announcement audience and use Preview to check the draft before posting. Only permitted audiences receive it." },
      { selector: '[data-tour="comms-direct"]', title: "Direct send", body: "Choose your recipients and channel, then use Preview to check the message before sending. Preview does not send anything and keeps your draft.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="comms-history"]', title: "History", body: "Review sent and scheduled messages and their delivery status. You can cancel eligible scheduled sends; sent messages remain in the delivery history." },
    ],
  },

  "transportation-v1": {
    title: "Transportation walkthrough",
    steps: [
      { selector: '[data-tour="transportation-help"]', title: "Transportation", body: "Book rides, manage driver availability, and plan routes to church." },
      { selector: '[data-tour="transport-book"]', title: "Request a ride", body: "Members request pickups; the system matches them with available drivers." },
      { selector: '[data-tour="transport-drivers"]', title: "Driver availability", body: "Drivers set their availability slots and vehicle capacity.", when: (c) => c.isAdmin || c.isLeader },
    ],
  },

  "analytics-v1": {
    title: "Analytics walkthrough",
    steps: [
      { selector: '[data-tour="analytics-help"]', title: "Analytics", body: "Live data-driven insights across attendance, growth, and engagement." },
      { selector: '[data-tour="analytics-charts"]', title: "Charts", body: "Trend charts for attendance, new members, follow-up conversion and more." },
      { selector: '[data-tour="analytics-reports"]', title: "Member reports", body: "Choose Reports for the member milestone, conversion and feedback reports you have access to." },
    ],
  },

  "exam-management-v1": {
    title: "Bible School walkthrough",
    steps: [
      { selector: '[data-tour="exam-management-help"]', title: "Bible School", body: "Register for courses, take exams, and view results." },
      { selector: '[data-tour="exam-sessions"]', title: "Exam sessions", body: "Manage exam sessions and their availability here.", when: (c) => c.isAdmin || c.isLeader || c.isReportsOfficer },
      { selector: '[data-tour="exam-applications"]', title: "Applications", body: "Review course applications and approval status here. You cannot approve your own enrolment." },
      { selector: '[data-tour="exam-results"]', title: "Course report", body: "Use Course Report to review registrations and course outcomes." },
      { selector: '[data-tour="exam-courses"]', title: "Your courses", body: "Find available courses and your registration status. Exams become available only when the course and session allow them." },
      { selector: '[data-tour="exam-register"]', title: "Register for a course", body: "Apply for a course when registration is open, then wait for any required approval." },
      { selector: '[data-tour="exam-statement"]', title: "Your statement", body: "When released, use Statement to view or download your results." },
    ],
  },

  "training-reports-v1": {
    title: "Training Reports walkthrough",
    steps: [
      { selector: '[data-tour="training-reports-help"]', title: "Training reports", body: "Track attendance for BFC, BCC, LCC, and LDC programs." },
      { selector: '[data-tour="training-attendees"]', title: "Training records & attendees", body: "Review recorded sessions here. Open the attendee control on a record to see attendance and progress." },
    ],
  },

  "wsf-v1": {
    title: "Home Cell walkthrough",
    steps: [
      { selector: '[data-tour="wsf-help"]', title: "Home Cell", body: "Manage Home Cell Fellowship centres, attendance, and reports." },
      { selector: '[data-tour="wsf-attendance"]', title: "Cell attendance", body: "Log who attended your Home Cell meeting each week." },
      { selector: '[data-tour="wsf-members"]', title: "Centre members", body: "See members assigned to your centre. Addresses auto-sync from member profiles." },
    ],
  },

  "sermon-notes-v1": {
    title: "Sermon Notes walkthrough",
    steps: [
      { selector: '[data-tour="sermon-notes-help"]', title: "Sermon notes", body: "Your personal notes on sermons, organised into folders." },
      { selector: '[data-tour="sn-folders"]', title: "Folders", body: "Group notes by series, book of the Bible, or topic." },
      { selector: '[data-tour="sn-new"]', title: "New note", body: "Create rich-text notes with headings, lists, and images. Handwriting is supported on touch devices." },
    ],
  },

  "personal-notes-v1": {
    title: "Personal Sermon Notes walkthrough",
    steps: [
      { selector: '[data-tour="personal-notes-help"]', title: "Welcome to your notes", body: "Keep your sermon notes here even without a church membership. Use Tour whenever you need another walkthrough." },
      { selector: '[data-tour="pn-plan"]', title: "Your personal plan", body: "See your current access and the saved subscription price here. Manage plan opens billing options. If access lapses, you can still read, print and delete notes, but not add, edit or move them." },
      { selector: '[data-tour="sn-folders"]', title: "Find your notes", body: "Use All Notes, Unfiled or a folder to find your notes. Your notes and folders stay with your account when you join a church." },
      { selector: '[data-tour="sn-new"]', title: "Create a note", body: "Add a sermon title, speaker, date and your notes. You can create and edit notes while your access is active.", when: (c) => c.canWrite },
      { selector: '[data-tour="pn-tab-reading"]', title: "Your Bible reading plan", body: "Open Reading Plan to choose Proverbs, the Gospels, Psalms, the New Testament or The whole Bible in a year. The whole-Bible plan covers all 66 books from Genesis to Revelation in 365 readings. Read the day's KJV passage, then answer two quick questions about it to tick it off while your access is active. Reading and ticking need internet; your saved progress stays readable if access lapses." },
      { selector: '[data-tour="pn-tab-trivia"]', title: "Daily Bible Trivia", body: "Open Bible Trivia for five daily KJV questions and unlimited practice while your access is active. Daily quizzes save points and streaks; practice does not add points. Your past scores stay readable if access lapses." },
      { selector: '[data-tour="pn-tab-awards"]', title: "Badges and an optional scoreboard", body: "Earn separate reading and Bible Trivia badges for 7, 30 and 100 days in a row. Join the scoreboard only if you want to, using a nickname. People on it see nicknames and points, never your notes or email. View weekly or all-time points, or leave whenever you like. There are no cash or token rewards." },
      { selector: '[data-tour="pn-password"]', title: "Account security", body: "Change your password here using your current password. When you join a church, your personal subscription is not cancelled automatically; manage it yourself if you no longer need it." },
    ],
  },

  "testimony-v1": {
    title: "Testimony walkthrough",
    steps: [
      { selector: '[data-tour="testimony-help"]', title: "Testimony", body: "Share what God has done - structured spiritual breakthrough sharing." },
      { selector: '[data-tour="testimony-new"]', title: "Share a testimony", body: "Describe what happened and what God has done, then submit your testimony. Use My Testimonies to review previous submissions." },
    ],
  },

  "unit-tasks-v1": {
    title: "Unit Tasks walkthrough",
    steps: [
      { selector: '[data-tour="unit-tasks-help"]', title: "Unit tasks", body: "Assign, track and complete tasks within your unit." },
      { selector: '[data-tour="tasks-new"]', title: "New service roster", body: "Create a service roster and assign responsibilities to your unit members.", when: (c) => c.isAdmin || c.isLeader },
      { selector: '[data-tour="tasks-report"]', title: "Report", body: "See completion rates and outstanding items across the unit." },
    ],
  },

  "inventory-v1": {
    title: "Inventory walkthrough",
    steps: [
      { selector: '[data-tour="inventory-help"]', title: "Inventory", body: "Track church property, equipment, and consumables." },
      { selector: '[data-tour="inv-items"]', title: "Items", body: "Add or edit items - category, location, condition, and photos." },
      { selector: '[data-tour="inv-inspections"]', title: "Inspections", body: "Run scheduled inspections using checklists and record the results.", when: (c) => c.isAdmin || c.isLeader },
    ],
  },

  "reports-v1": {
    title: "Reports Hub walkthrough",
    steps: [
      { selector: '[data-tour="reports-help"]', title: "Reports Hub", body: "One place to view read-only reports across every module - Members, Attendance, Follow-ups, Home Cell, Bible School, and more." },
    ],
  },

  "settings-v1": {
    title: "Settings walkthrough",
    steps: [
      { selector: '[data-tour="settings-help"]', title: "Settings", body: "Church-wide configuration - branding, modules, templates, integrations and danger zone." },
      { selector: '[data-tour="settings-sections"]', title: "Choose a settings section", body: "On phones, use this selector to open Branding, Notifications and other available sections. Replay tours is in Notifications; platform admins manage feature switches." },
      { selector: '[data-tour="settings-modules"]', title: "Modules", body: "Platform admins control feature switches. Disabled features are hidden from church users; this section is shown only when you have permission." },
      { selector: '[data-tour="settings-branding"]', title: "Branding", body: "Your logo, colours, dashboard banner, and social preview images." },
      { selector: '[data-tour="settings-restart-tours"]', title: "Replay tours", body: "Open Notifications, then use Replay all tours to reset your guides. Each guide can play again when you visit its page." },
      { selector: '[data-tour="settings-danger"]', title: "Danger zone", body: "Permanent operations - data purge, backups, tenant deletion. Handle with care.", when: (c) => c.isTenantOwner || c.isSuperAdmin },
    ],
  },

  "tenant-admin-v1": {
    title: "Tenant Admin walkthrough",
    steps: [
      { selector: '[data-tour="tenant-admin-help"]', title: "Tenant Admin", body: "Super-admin oversight across every church on the platform." },
      { selector: '[data-tour="ta-tenants"]', title: "Tenants", body: "Manage church accounts, access, settings and lifecycle status here." },
      { selector: '[data-tour="ta-billing"]', title: "Pricing", body: "Set platform pricing, including the Personal Sermon Notes price and trial period. Personal sign-up and checkout use the saved settings." },
      { selector: '[data-tour="ta-integrations"]', title: "Integrations", body: "DomiFort and other global API tokens live here." },
      { selector: '[data-tour="ta-personal-notes"]', title: "Personal Notes users and nicknames", body: "Open Personal Notes to view personal users and plan status without reading their notes. Manage plans or grant/block access; an override does not change their charges. The Scoreboard nicknames list lets you search and remove an unsuitable nickname after entering your password. Their points, streaks and badges stay saved, and they can rejoin with a different nickname." },
      { selector: '[data-tour="ta-broadcast"]', title: "Broadcast on-screen alerts", body: "Preview a draft or saved alert, edit it, and activate or deactivate it. Deleting an alert requires your account password." },
    ],
  },

  "user-management-v1": {
    title: "User Management walkthrough",
    steps: [
      { selector: '[data-tour="user-management-help"]', title: "Users & roles", body: "Manage app users, roles and unit leader assignments." },
      { selector: '[data-tour="um-invite"]', title: "Add or invite a user", body: "Use Add User to provide their details and permitted role. A new person must verify their email or accept their invitation before joining your church." },
      { selector: '[data-tour="um-roles"]', title: "Assign roles", body: "Grant admin, reports officer, or leader roles. Roles are stored securely, separately from profiles." },
    ],
  },

  "my-family-v1": {
    title: "My Family walkthrough",
    steps: [
      { selector: '[data-tour="mf-help"]', title: "Welcome to My Family", body: "This is where you register your children, choose who is allowed to collect them, and issue one-time pickup codes. You can re-open this tour any time from this help button." },
      { selector: '[data-tour="mf-add-child"]', title: "Add each of your children", body: "Tap Add Early Years child to create a profile: name, date of birth, age group, allergies and any notes for the Children Church workers." },
      { selector: '[data-tour="mf-child-card"]', title: "Manage a child", body: "Each card shows your child. Use Edit to update details. The 'In care' badge appears when they're checked in at Children Church." },
      { selector: '[data-tour="mf-authorised"]', title: "Authorised pickup adults", body: "By default only you can pick up your child. Add trusted adults here (co-parent, grandparent, family friend) so they can collect too. Search by member name." },
      { selector: '[data-tour="mf-onetime"]', title: "One-time pickup code", body: "Need someone not on the list to collect just today? Issue a one-time code. Share it with them - it expires that same day and can only be used once." },
    ],
  },

  "children-church-v1": {
    title: "Children Church walkthrough",
    steps: [
      { selector: '[data-tour="cc-help"]', title: "Welcome to Children Church", body: "This is the desk workflow: drop off children safely, verify who collects them, and (for leaders) review reports. You can re-open this tour any time." },
      { selector: '[data-tour="cc-tab-checkin"]', title: "1. Drop-off / Check-in", body: "Search for the family by child, parent name or phone, then check the child in. A PIN is generated and sent to the parent by in-app notification, email and SMS." },
      { selector: '[data-tour="cc-tab-pickup"]', title: "2. Pickup", body: "At pickup, verify the collecting adult here. They must be an authorised adult, use the parent's PIN, or present a one-time pickup code." },
      { selector: '[data-tour="cc-tab-all"]', title: "All Early Years children", body: "Leaders and admins can browse every child registered in the tenant, view profiles, allergies and medical notes.", when: (ctx) => ctx.isLeader || ctx.isAdmin },
      { selector: '[data-tour="cc-tab-report"]', title: "Report", body: "Leaders and admins see the attendance report - filter by date range, export, and (admins only) remove stale records.", when: (ctx) => ctx.isLeader || ctx.isAdmin },
    ],
  },
};

// Feature page each tour belongs to; tours for switched-off features are skipped.
export const TOUR_FEATURES = {
  "members-v1": "/members", "events-v1": "/events", "church-unit-v1": "/church-unit",
  "attendance-v1": "/attendance", "church-attendance-v1": "/church-attendance",
  "followups-v1": "/followups", "pastoral-care-v1": "/pastoral-care",
  "communications-v1": "/communications", "transportation-v1": "/transportation",
  "analytics-v1": "/analytics", "exam-management-v1": "/exam-management",
  "training-reports-v1": "/training-reports", "wsf-v1": "/wsf",
  "sermon-notes-v1": "/sermon-notes", "testimony-v1": "/testimony",
  "unit-tasks-v1": "/unit-tasks", "inventory-v1": "/inventory", "reports-v1": "/reports",
  "user-management-v1": "/user-management", "my-family-v1": "/my-family",
  "children-church-v1": "/children-church",
};

export function resolveSteps(tourId, ctx = {}) {
  const t = TOURS[tourId];
  if (!t) return [];
  const on = typeof ctx.isFeatureEnabled === "function" ? ctx.isFeatureEnabled : () => true;
  if (!on(t.feature || TOUR_FEATURES[tourId])) return [];
  return t.steps.filter((s) => (!s.feature || on(s.feature)) && (typeof s.when === "function" ? s.when(ctx) : true));
}
