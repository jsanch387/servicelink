/**
 * Structured Data Component
 *
 * Generates JSON-LD structured data for better SEO and search engine understanding.
 * Helps search engines understand the business information and improves search results.
 */

import {
  publicSpecialtyLabels,
  publicTradeLine,
} from '@/constants/businessSpecialties';
import type { PublicBookingFlowLocale } from '@/constants/routes';
import { CompleteBusinessProfile } from '@/features/business-profile/types/businessProfile';
import {
  getProfileCoverDisplaySrc,
  getProfileLogoDisplaySrc,
} from '@/features/business-profile/utils/workPhotoSrc';
import { generatePublicProfileShareDescription } from '@/features/business-profile/utils/publicProfileShareCopy';
import { localizedServiceCopy } from '@/features/services/utils/localizedServiceCopy';
import React from 'react';

interface StructuredDataProps {
  businessProfile: CompleteBusinessProfile;
  slug: string;
  /** Resolved public booking language. Service names and descriptions follow it. */
  bookingFlowLocale?: PublicBookingFlowLocale;
}

export const StructuredData: React.FC<StructuredDataProps> = ({
  businessProfile,
  slug,
  bookingFlowLocale = 'en',
}) => {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || 'https://myservicelink.app'
  ).replace(/\/$/, '');

  const tradeLine = publicTradeLine(
    businessProfile.business_type,
    businessProfile.specialties
  );
  const specialtyLabels = publicSpecialtyLabels(
    businessProfile.business_type,
    businessProfile.specialties
  );

  const logoSrc = businessProfile.logo_url?.trim()
    ? getProfileLogoDisplaySrc(businessProfile.logo_url)
    : undefined;
  const imageSrc = businessProfile.cover_image_url?.trim()
    ? getProfileCoverDisplaySrc(businessProfile.cover_image_url)
    : logoSrc;

  // Generate structured data for Local Business
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: businessProfile.business_name,
    description: generatePublicProfileShareDescription({
      bio: businessProfile.bio,
      businessName: businessProfile.business_name,
      tradeLine,
      serviceArea: businessProfile.service_area,
    }),
    url: `${siteUrl}/${slug}`,
    image: imageSrc,
    logo: logoSrc,
    telephone: businessProfile.phone_number_call,
    email: businessProfile.email,
    address: businessProfile.service_area
      ? {
          '@type': 'PostalAddress',
          addressLocality: businessProfile.service_area.split(',')[0]?.trim(),
          addressRegion: businessProfile.service_area.split(',')[1]?.trim(),
          addressCountry: 'US',
        }
      : undefined,
    areaServed: businessProfile.service_area
      ? {
          '@type': 'City',
          name: businessProfile.service_area.split(',')[0]?.trim(),
        }
      : undefined,
    serviceType:
      specialtyLabels.length === 1
        ? specialtyLabels[0]
        : specialtyLabels.length > 1
          ? specialtyLabels
          : undefined,
    hasOfferCatalog: businessProfile.services?.length
      ? {
          '@type': 'OfferCatalog',
          name: 'Services',
          itemListElement: businessProfile.services.map((service, index) => {
            const copy = localizedServiceCopy(bookingFlowLocale, service);
            return {
              '@type': 'Offer',
              itemOffered: {
                '@type': 'Service',
                name: copy.name,
                description: copy.description,
                provider: {
                  '@type': 'LocalBusiness',
                  name: businessProfile.business_name,
                },
              },
              price: service.price_cents
                ? (service.price_cents / 100).toString()
                : undefined,
              priceCurrency: 'USD',
              position: index + 1,
            };
          }),
        }
      : undefined,
    makesOffer: businessProfile.services?.map(service => {
      const copy = localizedServiceCopy(bookingFlowLocale, service);
      return {
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: copy.name,
          description: copy.description,
        },
        price: service.price_cents
          ? (service.price_cents / 100).toString()
          : undefined,
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      };
    }),
    potentialAction: {
      '@type': 'ContactAction',
      target: `tel:${businessProfile.phone_number_call}`,
    },
    sameAs: businessProfile.website ? [businessProfile.website] : undefined,
    foundingDate: businessProfile.created_at,
    aggregateRating: businessProfile.images?.length
      ? {
          '@type': 'AggregateRating',
          ratingValue: '5.0',
          reviewCount: businessProfile.images.length,
          bestRating: '5',
          worstRating: '1',
        }
      : undefined,
  };

  // Remove undefined properties to clean up the JSON
  const cleanStructuredData = JSON.parse(
    JSON.stringify(structuredData, (key, value) =>
      value === undefined ? undefined : value
    )
  );

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(cleanStructuredData, null, 2),
      }}
    />
  );
};
