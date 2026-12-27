"use client";

import { useEffect, useState, type FormEvent } from "react";
import { text, type Lang } from "../content/i18n";
import { shop } from "../content/shop";
import type { BarberInfo, ServiceInfo } from "../server/booking/repository";
import { price } from "./pages";

const empty = { firstName: "", lastName: "", phone: "", email: "", notes: "" };
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function BookingWizard({ lang }: { lang: Lang }) {
  const t = text[lang].wizard;
  const locale = lang === "bg" ? "bg-BG" : "en-GB";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: shop.timeZone }).format(new Date());
  const last = iso(new Date(Date.parse(today) + shop.maxAdvanceDays * 86_400_000));

  const [step, setStep] = useState(0);
  const [services, setServices] = useState<ServiceInfo[]>();
  const [barbers, setBarbers] = useState<BarberInfo[]>();
  const [service, setService] = useState<ServiceInfo>();
  const [barber, setBarber] = useState<BarberInfo>();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>();
  const [slot, setSlot] = useState("");
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState("");
  const [attempt, setAttempt] = useState(0);

  const message = (code?: string) => t.errors[code as keyof typeof t.errors] ?? t.errors.OTHER;

  async function call(url: string, init?: RequestInit) {
    const response = await fetch(url, init);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error?.code ?? "OTHER");
    return body;
  }

  useEffect(() => {
    Promise.all([call("/api/services"), call("/api/barbers")])
      .then(([s, b]) => {
        setServices(s.services);
        setBarbers(b.barbers);
      })
      .catch((e) => setError(message(e.message)));
  }, [attempt]);

  useEffect(() => {
    if (!service || !barber || !date) return;
    let current = true; // ignore answers for a date the visitor has left
    setSlots(undefined);
    call(`/api/availability?serviceId=${service.id}&barberId=${barber.id}&date=${date}`)
      .then((body) => current && setSlots(body.slots))
      .catch((e) => current && setError(message(e.message)));
    return () => {
      current = false;
    };
  }, [service, barber, date, attempt]);

  const go = (next: number) => {
    setError("");
    setStep(next);
  };

  const time = (value: string) =>
    new Date(value).toLocaleTimeString(locale, { timeZone: shop.timeZone, hour: "2-digit", minute: "2-digit" });
  const longDate = (value: string) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const serviceName = (s: ServiceInfo) => (lang === "bg" && s.nameBg) || s.name;
  const barberName = (b: BarberInfo) => (lang === "bg" && b.nameBg) || b.name;

  async function confirm() {
    setSending(true);
    setError("");
    try {
      const booking = await call("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceId: service!.id, barberId: barber!.id, startsAt: slot, ...form }),
      });
      setReference(booking.reference);
    } catch (e) {
      const code = (e as Error).message;
      if (code === "SLOT_UNAVAILABLE") {
        setStep(3);
        setSlot("");
        setAttempt((n) => n + 1); // reload the free times
      }
      setError(message(code));
    } finally {
      setSending(false);
    }
  }

  if (reference) {
    return (
      <section className="wizard">
        <h1>{t.done}</h1>
        <p>{serviceName(service!)} · {barberName(barber!)}</p>
        <p>{longDate(date)}, {time(slot)}</p>
        <p>{t.reference}: <strong className="reference">{reference}</strong></p>
        <p>{t.keep} <a href={shop.phoneLink}>{shop.phone}</a></p>
      </section>
    );
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const shift = (by: number) => setMonth(iso(new Date(Date.UTC(year, monthNumber - 1 + by, 1))).slice(0, 7));

  const submitDetails = (event: FormEvent) => {
    event.preventDefault();
    go(5);
  };

  const field = (name: keyof typeof empty, label: string, props: object) => (
    <label>
      {label}
      <input value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} />
    </label>
  );

  return (
    <section className="wizard">
      <ol className="progress">
        {t.steps.map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} className={i <= step ? "on" : ""}>
            <span>{name}</span>
          </li>
        ))}
      </ol>
      <h1>{t.steps[step]}</h1>
      {error && (
        <p role="alert" className="error">
          {error}{" "}
          <button type="button" className="link" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>{t.retry}</button>
        </p>
      )}

      {step === 0 && (services ? (
        <div className="choices">
          {services.map((s) => (
            <button key={s.id} type="button" onClick={() => { setService(s); setSlot(""); go(1); }}>
              {serviceName(s)} · {s.durationMin} {text[lang].minutes} · {price(s.priceCents, lang)}
            </button>
          ))}
        </div>
      ) : <p>{t.loading}</p>)}

      {step === 1 && (
        <div className="choices">
          {barbers?.map((b) => (
            <button key={b.id} type="button" onClick={() => { setBarber(b); setSlot(""); go(2); }}>{barberName(b)}</button>
          ))}
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="month">
            <button type="button" aria-label={t.previousMonth} disabled={month <= today.slice(0, 7)} onClick={() => shift(-1)}>‹</button>
            <strong>{first.toLocaleDateString(locale, { timeZone: "UTC", month: "long", year: "numeric" })}</strong>
            <button type="button" aria-label={t.nextMonth} disabled={month >= last.slice(0, 7)} onClick={() => shift(1)}>›</button>
          </div>
          <div className="calendar">
            {Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, i) => <span key={`gap${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const value = `${month}-${String(i + 1).padStart(2, "0")}`;
              const closed = new Date(`${value}T00:00:00Z`).getUTCDay() === 0;
              return (
                <button key={value} type="button" aria-label={longDate(value)} aria-pressed={value === date}
                  disabled={closed || value < today || value > last}
                  onClick={() => { setDate(value); setSlot(""); go(3); }}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <p>{longDate(date)}</p>
          {!slots ? <p>{t.loading}</p> : slots.length === 0 ? <p>{t.noTimes}</p> : (
            <div className="times">
              {slots.map((s) => (
                <button key={s} type="button" onClick={() => { setSlot(s); go(4); }}>{time(s)}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <form onSubmit={submitDetails}>
          {field("firstName", t.firstName, { required: true, maxLength: 60, autoComplete: "given-name" })}
          {field("lastName", t.lastName, { required: true, maxLength: 60, autoComplete: "family-name" })}
          {field("phone", t.phone, { required: true, type: "tel", pattern: "\\+?[0-9 \\(\\)\\-]{6,20}", autoComplete: "tel" })}
          {field("email", t.email, { required: true, type: "email", maxLength: 120, autoComplete: "email" })}
          {field("notes", t.notes, { maxLength: 500 })}
          <button className="button" type="submit">{t.next}</button>
        </form>
      )}

      {step === 5 && (
        <div>
          <p>{serviceName(service!)} · {price(service!.priceCents, lang)}</p>
          <p>{barberName(barber!)}</p>
          <p>{longDate(date)}, {time(slot)}</p>
          <p>{form.firstName} {form.lastName}, {form.phone}, {form.email}</p>
          {form.notes && <p>{form.notes}</p>}
          <button className="button" type="button" disabled={sending} onClick={confirm}>
            {sending ? t.sending : t.confirm}
          </button>
        </div>
      )}

      {step > 0 && <button type="button" className="link" onClick={() => go(step - 1)}>{t.back}</button>}
    </section>
  );
}
