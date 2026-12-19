import { describe, expect, it } from 'vitest';
import { withBookingEmbedPath } from '../bookingEmbedQuery';
import {
  buildWebsiteEmbedInstall,
  isWebsiteEmbedSlug,
} from '../buildEmbedInstall';

describe('withBookingEmbedPath', () => {
  it('adds embed=1 only for the website modal', () => {
    expect(withBookingEmbedPath('/shop/book', false)).toBe('/shop/book');
    expect(withBookingEmbedPath('/shop/book?lang=es', true)).toBe(
      '/shop/book?lang=es&embed=1'
    );
    expect(
      withBookingEmbedPath('/shop/book/v2/time?lang=es', true, 'popup')
    ).toBe('/shop/book/v2/time?lang=es&embed=1&mode=popup');
  });
});

describe('buildWebsiteEmbedInstall', () => {
  it('rejects an empty or unsafe slug', () => {
    expect(isWebsiteEmbedSlug('')).toBe(false);
    expect(isWebsiteEmbedSlug('../admin')).toBe(false);
    expect(buildWebsiteEmbedInstall('Bad Slug', 'inline')).toBeNull();
  });

  it('builds the four install snippets from the public booking link', () => {
    const inline = buildWebsiteEmbedInstall('sunday-auto', 'inline');
    const popup = buildWebsiteEmbedInstall('sunday-auto', 'popup');
    const floating = buildWebsiteEmbedInstall('sunday-auto', 'floating');
    const link = buildWebsiteEmbedInstall('sunday-auto', 'link');

    expect(inline?.code).toContain('data-servicelink-inline="sunday-auto"');
    expect(inline?.code).toContain('https://myservicelink.app/embed.js');
    expect(inline?.frameUrl).toBe(
      'https://myservicelink.app/sunday-auto/book/v2?embed=1&mode=inline'
    );
    expect(popup?.frameUrl).toBe(
      'https://myservicelink.app/sunday-auto/book/v2?embed=1&mode=popup'
    );
    expect(popup?.code).toContain('data-servicelink-button');
    expect(popup?.code).toContain('https://myservicelink.app/sunday-auto');
    expect(floating?.code).toContain('data-servicelink-float="sunday-auto"');
    expect(link?.code).toBe('https://myservicelink.app/sunday-auto');
  });
});
