import { text, type Lang } from "../content/i18n";
import { shop } from "../content/shop";
import type { ServiceInfo } from "../server/booking/repository";

type Props = { lang: Lang };

export const price = (cents: number, lang: Lang) =>
  new Intl.NumberFormat(lang === "bg" ? "bg-BG" : "en-IE", { style: "currency", currency: "EUR" }).format(cents / 100);

function ServiceList({ lang, services }: Props & { services: ServiceInfo[] }) {
  const t = text[lang];
  return (
    <ul className="menu">
      {services.map((s) => (
        <li key={s.id}>
          <div>
            <h3>{(lang === "bg" && s.nameBg) || s.name}</h3>
            <p>{(lang === "bg" && s.descriptionBg) || s.description} · {s.durationMin} {t.minutes}</p>
          </div>
          <strong>{price(s.priceCents, lang)}</strong>
        </li>
      ))}
    </ul>
  );
}

function Hours({ lang }: Props) {
  const t = text[lang];
  return (
    <section>
      <h2>{t.hoursTitle}</h2>
      <p>{t.days}: {shop.opens} – {shop.closes}</p>
      <p>{t.sunday}</p>
    </section>
  );
}

function Details({ lang }: Props) {
  const t = text[lang];
  return (
    <section>
      <h2>{t.contactTitle}</h2>
      <p>{t.address}: {shop.address[lang]}</p>
      <p>{t.phone}: <a href={shop.phoneLink}>{shop.phone}</a></p>
      <p>Instagram: <a href={shop.instagramUrl}>@{shop.instagram}</a></p>
    </section>
  );
}

export function Home({ lang, services }: Props & { services: ServiceInfo[] }) {
  const t = text[lang];
  return (
    <>
      <section className="hero">
        <h1>{shop.name}</h1>
        <p className="tagline">{t.tagline}</p>
        <p>{t.intro}</p>
        <a className="button" href={`/${lang}/book`}>{t.book}</a>
      </section>
      <section>
        <h2>{t.servicesTitle}</h2>
        <ServiceList lang={lang} services={services} />
      </section>
      <Hours lang={lang} />
      <Details lang={lang} />
    </>
  );
}

export function Services({ lang, services }: Props & { services: ServiceInfo[] }) {
  return (
    <section>
      <h1>{text[lang].servicesTitle}</h1>
      <ServiceList lang={lang} services={services} />
    </section>
  );
}

export function About({ lang }: Props) {
  const t = text[lang];
  return (
    <section>
      <h1>{t.aboutTitle}</h1>
      <p>{t.about}</p>
      <h2>{lang === "bg" ? "Ивайло" : "Ivaylo"}</h2>
      <p>{t.barber}</p>
    </section>
  );
}

export function Gallery({ lang }: Props) {
  const t = text[lang];
  return (
    <section>
      <h1>{t.galleryTitle}</h1>
      <p>{t.galleryEmpty}</p>
      <a className="button" href={shop.instagramUrl}>@{shop.instagram}</a>
    </section>
  );
}

export function Contact({ lang }: Props) {
  return (
    <>
      <Details lang={lang} />
      <Hours lang={lang} />
    </>
  );
}
