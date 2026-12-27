import type { ReactNode } from "react";
import { text, type Lang } from "../content/i18n";
import { shop } from "../content/shop";

export function Shell({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = text[lang];
  const other = lang === "bg" ? "en" : "bg";
  return (
    <>
      <header>
        <a className="logo" href={`/${lang}`}>{shop.name}</a>
        <nav>
          {(["services", "about", "gallery", "contact"] as const).map((page) => (
            <a key={page} href={`/${lang}/${page}`}>{t.nav[page]}</a>
          ))}
          <a href={`/${other}`} lang={other}>{t.switchTo}</a>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <p>{shop.name} · {shop.address[lang]}</p>
        <p>
          <a href={shop.phoneLink}>{shop.phone}</a> · <a href={shop.instagramUrl}>Instagram</a>
        </p>
      </footer>
      <a className="button floating" href={`/${lang}/book`}>{t.book}</a>
    </>
  );
}
