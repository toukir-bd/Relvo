import { pageMetadata } from "@/data/site";
import AboutHero from "./sections/AboutHero";
import StudioTopics from "./sections/StudioTopics";
import StudioStory from "./sections/StudioStory";
import Principles from "./sections/Principles";
import Process from "./sections/Process";
import StudioMethod from "./sections/StudioMethod";
// import CoreTeam from "./sections/CoreTeam";

export const metadata = pageMetadata(
  "Digital Design & Development Studio",
  "Learn about Relvo Dev, a digital design and development studio combining strategy, UI/UX, and engineering to create useful products for businesses worldwide.",
  "/about",
);

export default function AboutPage() {
  return (
    <div className="overflow-x-clip bg-secondary text-white">
      <AboutHero />
      <StudioStory />
      <StudioTopics />
      <Principles />
      <Process />
      {/* <CoreTeam /> */}
      <StudioMethod />
    </div>
  );
}
