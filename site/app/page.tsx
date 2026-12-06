import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { TryIt } from "@/components/TryIt";
import { Gestures } from "@/components/Gestures";
import { Privacy } from "@/components/Privacy";
import { Faq } from "@/components/Faq";
import { Close } from "@/components/Close";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { faq } from "@/content/copy";
import { countGestures, readGestures } from "@/lib/packs";
import { readProduct } from "@/lib/product";

export default function Home() {
  const gestures = readGestures();
  const product = readProduct();
  const counts = countGestures(gestures);
  const questions = faq.items({ minChrome: product.minChrome, counts });

  return (
    <>
      <Header />
      <main id="main">
        <Hero gestures={gestures} />
        <Gestures gestures={gestures} counts={counts} />
        <TryIt />
        <Privacy product={product} />
        <Faq items={questions} />
        <Close product={product} />
      </main>
      <Footer />
      <JsonLd product={product} questions={questions} />
    </>
  );
}
