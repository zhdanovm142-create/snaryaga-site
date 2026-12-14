import { PRODUCTS } from "@/data/products";
import SiteChrome from "@/components/site/SiteChrome";
import StructuredData from "@/components/site/StructuredData";
import Hero from "@/components/site/Hero";
import Marquee from "@/components/site/Marquee";
import Categories from "@/components/site/Categories";
import SectionDivider from "@/components/site/SectionDivider";
import Tech from "@/components/site/Tech";
import Compare from "@/components/site/Compare";
import CompareTable from "@/components/site/CompareTable";
import Guarantees from "@/components/site/Guarantees";
import About from "@/components/site/About";
import Charity from "@/components/site/Charity";
import Footer from "@/components/site/Footer";

import CatalogToolbar from "@/components/site/CatalogToolbar";
import RecentlyViewed from "@/components/site/RecentlyViewed";
import Poncho from "@/components/site/Poncho";
import Suits from "@/components/site/Suits";
import BurgerChooser from "@/components/site/BurgerChooser";
import IrCompare from "@/components/site/IrCompare";
import Faq from "@/components/site/Faq";
import ReviewsCarousel from "@/components/site/ReviewsCarousel";
import Newsletter from "@/components/site/Newsletter";
import Contact from "@/components/site/Contact";

// Keep anchor targets in static HTML, including before hydration.
export default function Home() {
  return (
    <>
      {/* JSON-LD главной страницы: Organization + WebSite + Product[] + FAQPage.
          Рендерится именно здесь (а не в layout): FAQPage/Product описывают
          контент ЭТОЙ страницы. У /contact — своя ContactPage-разметка. */}
      <StructuredData />
      <SiteChrome>
      <main className="flex-1 sn-landing">
        <Hero count={PRODUCTS.length} />
        <Marquee />
        <Categories />
        <CatalogToolbar />
        <RecentlyViewed />
        <Poncho />
        <Suits />
        <BurgerChooser />
        <SectionDivider variant="diamond" />
        <Tech />
        <SectionDivider variant="line" label="Инструкция" color="coyote" />
        <Compare />
        <CompareTable />
        <IrCompare />
        <SectionDivider variant="diamond" />
        <Guarantees />
        <SectionDivider variant="tag" label="Вопросы" color="olive" />
        <Faq />
        <About />
        <Charity />
        <SectionDivider variant="tag" label="Отзывы" color="olive" />
        <ReviewsCarousel />
        <Newsletter />
        <Contact />
      </main>
      <Footer />
      </SiteChrome>
    </>
  );
}
