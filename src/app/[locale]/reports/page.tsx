import { SectionPage, sectionMetadata } from "@/components/section-page";

export const generateMetadata = () => sectionMetadata("reports");

export default function Page() {
  return <SectionPage section="reports" />;
}
