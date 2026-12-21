// ── Short in-page tips for the "What's this?" help pointer ──
// Keyed by the data-help attribute placed on the element being explained.
// Body copy is deliberately short: two or three lines, under ~240 characters.

export interface HelpTip {
  title: string;
  body: string;
  articleSlug?: string;
}

export const HELP_TIPS: Record<string, HelpTip> = {
  // Sidebar navigation
  'nav-dashboard': {
    title: 'Your dashboard',
    body: 'Your planning hub. The countdown, quick stats, anything needing your attention and your next tasks, all on one page.',
    articleSlug: 'dashboard-overview',
  },
  'nav-guests': {
    title: 'Guests and households',
    body: 'Everyone on your list lives here. Add guests one at a time or import a spreadsheet, then group people into households so one invitation covers a family.',
    articleSlug: 'adding-guests',
  },
  'nav-invitations': {
    title: 'Invitations',
    body: 'Design your invitations, send them by email and watch the replies come in. Every guest gets their own private link to the guest portal.',
    articleSlug: 'creating-invitations',
  },
  'nav-seating': {
    title: 'Seating plans',
    body: 'Lay out your tables, drag guests into place and print the table cards. The assistant can suggest a plan if you would rather start from one.',
    articleSlug: 'seating-plans',
  },
  'nav-budget': {
    title: 'Budget',
    body: 'Set what you plan to spend, log what you have committed and record each payment. Reports show where the money is going at a glance.',
    articleSlug: 'setting-up-budget',
  },
  'nav-suppliers': {
    title: 'Vendors',
    body: 'Keep every supplier in one place: contact details, quotes, documents and appointment dates. You can link a supplier to a budget line too.',
    articleSlug: 'supplier-management',
  },
  'nav-website': {
    title: 'Wedding website',
    body: 'Your public page for guests: your story, the day\u2019s events, travel notes and photos. Publish it once you are happy with how it looks.',
    articleSlug: 'wedding-website-builder',
  },
  'nav-gallery': {
    title: 'Gallery and photo wall',
    body: 'Collect photos from guests, approve them, and show the best on a live wall at the reception. You can print a QR code for the tables as well.',
    articleSlug: 'gallery-moderation',
  },
  'nav-travel': {
    title: 'Travel',
    body: 'Accommodation, transport and local recommendations for your guests. Anything you add here appears in their guest portal.',
    articleSlug: 'guest-portal-explained',
  },
  'nav-tasks': {
    title: 'Tasks',
    body: 'Your shared to-do list. Add tasks, give them a due date and tick them off as you go. Overdue items also appear on your dashboard.',
    articleSlug: 'setup-checklist',
  },
  'nav-settings': {
    title: 'Privacy and data',
    body: 'Decide whether search engines can find your wedding page, and download or delete your data whenever you need to.',
    articleSlug: 'privacy-settings',
  },

  // Gallery
  'gallery-upload': {
    title: 'Upload media',
    body: 'Add photos or videos from your phone or computer. Pick an album first; new uploads wait for your approval unless you switch that off.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-albums': {
    title: 'Albums',
    body: 'Albums group photos together, such as Getting Ready or Dancing. You can choose which guests are allowed to see each one.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-moderation': {
    title: 'Moderation',
    body: 'Every guest upload waits here for your yes or no. Approve the keepers, reject the rest, and add approved photos to the wall if you like.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-live-wall': {
    title: 'Live wall',
    body: 'The slideshow you show on a screen at the reception. Choose the pacing, captions and background, then open the wall on your television.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-qr-link': {
    title: 'Shared photo upload link',
    body: 'One QR code anyone at the wedding can scan to send photos straight to you. Print it on table cards or show it on the live wall.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-wall-monitor': {
    title: 'Wall monitor',
    body: 'Hand the wall to a friend for the evening. They get a private phone link to post or dismiss flagged photos without needing your login.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-auto-post': {
    title: 'Auto-post from the QR link',
    body: 'When this is on, photos that pass the safety check go straight onto the wall. Anything flagged still waits for a person to decide.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-approved-to-wall': {
    title: 'Approved photos go on the wall',
    body: 'Turn this on and every photo you approve appears on the live wall automatically. Turn it off to hand-pick what shows instead.',
    articleSlug: 'gallery-moderation',
  },
  'gallery-allow-videos': {
    title: 'Allow video uploads',
    body: 'Lets guests send short videos as well as photos. You can set the maximum length just underneath this switch.',
    articleSlug: 'gallery-moderation',
  },
};