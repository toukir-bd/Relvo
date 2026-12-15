import type { Metadata } from "next";

export const SITE_URL = "https://www.relvodev.com";
export const SITE_NAME = "Relvo Dev";

export const SITE_DESCRIPTION =
  "Relvo Dev is a digital design and development studio in Bangladesh creating websites, e-commerce experiences, and custom software for ambitious businesses worldwide.";

export function pageMetadata(title: string, description: string, path: string): Metadata {
  const url = `${SITE_URL}${path}`;
  const socialTitle = `${title} | ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", title: socialTitle, description, url, siteName: SITE_NAME },
    twitter: { card: "summary", title: socialTitle, description },
  };
}
