import { Header } from "@/components/Header";
import { SolutionTabs, type TabLink } from "./SolutionTabs";
import "./solutions.css";

/** «حلول كامبين»: a tab for each solution, and the open one right under them. */
export function SolutionsShell({ tabs, banner, children }: { tabs: TabLink[]; banner?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="page">
      <Header ctaHref="/contact" />
      <main className="container sl">
        {banner}
        <p className="sl-title">حلول كامبين</p>
        {tabs.length ? <SolutionTabs tabs={tabs} /> : null}
        {children}
      </main>
    </div>
  );
}
