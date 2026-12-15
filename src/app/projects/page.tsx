import ProjectsHero from "./sections/ProjectsHero";
import Projects from "./sections/Projects";
import Faq from "@/components/sections/Faq";
import { pageMetadata } from "@/data/site";

export const metadata = pageMetadata(
  "Digital Projects & Case Studies",
  "Explore Relvo Dev's website, software, and digital product case studies, with selected work designed and developed for businesses worldwide.",
  "/projects",
);

export default function ProjectsPage() {
  return (
    <div className="overflow-x-clip bg-[#081111] text-white">
      <ProjectsHero />
      <Projects />
      <Faq />
    </div>
  );
}
