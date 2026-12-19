/**
 * Install snippets shops paste onto their own website.
 * URLs always use the public site so the copied code works after they leave
 * the dashboard, including when they are previewing on localhost.
 */

export const WEBSITE_EMBED_PUBLIC_ORIGIN = 'https://myservicelink.app';

export const WEBSITE_EMBED_BUTTON_LABEL = 'Book now';

export type WebsiteEmbedMode = 'inline' | 'popup' | 'floating' | 'link';

export const WEBSITE_EMBED_MODES: readonly {
  id: WebsiteEmbedMode;
  title: string;
  description: string;
}[] = [
  {
    id: 'inline',
    title: 'Inline',
    description: 'The booking form inside a page of your website.',
  },
  {
    id: 'popup',
    title: 'Pop-up button',
    description: 'A button that opens booking over your website.',
  },
  {
    id: 'floating',
    title: 'Floating button',
    description: 'A button in the corner of every page.',
  },
  {
    id: 'link',
    title: 'Link',
    description: 'Your booking link, for a button you already have.',
  },
];

export function isWebsiteEmbedSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 40;
}

export type WebsiteEmbedInstall = {
  code: string;
  note: string;
  bookingUrl: string;
  /** Address for builders that ask for a website URL instead of HTML. */
  frameUrl: string;
};

export function buildWebsiteEmbedInstall(
  slug: string,
  mode: WebsiteEmbedMode,
  origin: string = WEBSITE_EMBED_PUBLIC_ORIGIN
): WebsiteEmbedInstall | null {
  const cleanSlug = slug.trim().toLowerCase();
  const base = origin.replace(/\/$/, '');
  if (!isWebsiteEmbedSlug(cleanSlug) || !base) return null;

  const bookingUrl = `${base}/${cleanSlug}`;
  const frameUrl =
    mode === 'link'
      ? `${bookingUrl}/book/v2`
      : `${bookingUrl}/book/v2?embed=1&mode=${mode}`;
  const script = `${base}/embed.js`;
  const label = WEBSITE_EMBED_BUTTON_LABEL;

  if (mode === 'link') {
    return {
      code: bookingUrl,
      note: 'Use this address on a button you already have.',
      bookingUrl,
      frameUrl,
    };
  }

  if (mode === 'inline') {
    return {
      code: [
        `<div data-servicelink-inline="${cleanSlug}"><a href="${bookingUrl}">${label}</a></div>`,
        `<script src="${script}" async></script>`,
      ].join('\n'),
      note: `Paste this where the booking form should appear. If your site builder asks for a website address instead of code, use ${frameUrl}.`,
      bookingUrl,
      frameUrl,
    };
  }

  if (mode === 'popup') {
    return {
      code: [
        `<a href="${bookingUrl}" data-servicelink-button>${label}</a>`,
        `<script src="${script}" async></script>`,
      ].join('\n'),
      note: 'Paste this where the button should appear. To use a button you already have, link it to your booking link. With this code on the page, that link opens as a pop-up too.',
      bookingUrl,
      frameUrl,
    };
  }

  return {
    code: `<script src="${script}" data-servicelink-float="${cleanSlug}" async></script>`,
    note: 'Paste this once in your site footer or custom code so the button shows on every page.',
    bookingUrl,
    frameUrl,
  };
}

export function websiteEmbedPlatformSteps(bookingUrl: string): readonly {
  name: string;
  detail: string;
}[] {
  const embedPageUrl = `${bookingUrl}/book/v2?embed=1&mode=inline`;
  return [
    {
      name: 'Wix',
      detail: `Add Elements → Embed Code → Embed a site, then paste ${embedPageUrl}. For the floating button, use Settings → Custom Code (needs a paid plan and your own domain).`,
    },
    {
      name: 'Squarespace',
      detail:
        'Add a Code block for Inline or Pop-up button, or Code Injection → Footer for the floating button. Needs the Core plan or higher; on Basic, link a button to your booking link.',
    },
    {
      name: 'WordPress',
      detail:
        'Add a Custom HTML block. WordPress.com needs a paid plan with plugins.',
    },
    {
      name: 'GoDaddy',
      detail:
        'Add an HTML section and paste the Inline code, or link a button to your booking link.',
    },
    {
      name: 'Webflow',
      detail:
        'Add a Code Embed element. For the floating button, use Site settings → Custom code → Footer code.',
    },
    {
      name: 'Shopify',
      detail: 'Online Store → Edit theme → Add section → Custom Liquid.',
    },
    {
      name: 'Google Sites',
      detail: `Insert → Embed → By URL, then paste ${embedPageUrl}.`,
    },
  ];
}
