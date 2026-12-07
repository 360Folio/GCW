import { SectionPage, sectionMetadata } from "@/components/section-page";

export const generateMetadata = () => sectionMetadata("infographics");

export default function Page() {
  return <SectionPage section="infographics" />;
}
