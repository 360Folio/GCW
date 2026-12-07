import { SectionPage, sectionMetadata } from "@/components/section-page";

export const generateMetadata = () => sectionMetadata("opinion");

export default function Page() {
  return <SectionPage section="opinion" />;
}
