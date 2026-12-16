import { pageMetadata } from "@/data/site";
import ServicesHero from "./sections/ServicesHero";
import Services from "./sections/Services";

export const metadata = pageMetadata(
  "Web Design & Software Development Services",
  "Explore Relvo Dev's UI/UX design, website and e-commerce development, branding, and custom software services for businesses worldwide.",
  "/services",
);

export default function ServicesPage() {
  return (
    <div className="bg-secondary text-white">
      <ServicesHero />
      <Services />
    </div>
  );
}
