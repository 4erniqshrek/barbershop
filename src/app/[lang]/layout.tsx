import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Shell } from "../../components/Shell";
import { isLang, languages, text } from "../../content/i18n";
import { shop } from "../../content/shop";
import "../globals.css";

type Params = { params: Promise<{ lang: string }> };

export const generateStaticParams = () => languages.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Params) {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  return { title: `${shop.name} – ${text[lang].tagline}`, description: text[lang].intro };
}

export default async function Layout({ children, params }: Params & { children: ReactNode }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang}>
      <body>
        <Shell lang={lang}>{children}</Shell>
      </body>
    </html>
  );
}
