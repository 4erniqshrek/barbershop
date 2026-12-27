"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Lang } from "../content/i18n";
import type { AdminAppointment, AdminService, Closure, Status } from "../server/admin/repository";

const bg = {
  title: "Администрация", email: "Имейл", password: "Парола", signIn: "Вход", signOut: "Изход",
  from: "От", to: "До", search: "Търсене по име, телефон или номер", all: "Всички",
  today: "Днес", upcoming: "Предстоящи", cancelled: "Отказани", total: "Общо", revenue: "Очакван приход",
  perDay: "Часове по дни", appointments: "Часове", none: "Няма часове.",
  CONFIRMED: "Потвърден", PENDING: "Чакащ", COMPLETED: "Приключен", CANCELLED: "Отказан", NO_SHOW: "Неявяване",
  confirm: "Потвърди", complete: "Приключи", cancel: "Откажи", noShow: "Не дойде", move: "Премести",
  sure: "Сигурни ли сте? Обадете се на клиента, защото не получава известие.",
  walkin: "Добави клиент без резервация", name: "Име", phone: "Телефон", date: "Дата", time: "Час",
  add: "Добави", block: "Блокирай часове", dayoff: "Почивни дни", remove: "Премахни",
  affected: "Клиенти с часове в тези дни, на които да се обадите:",
  services: "Услуги", nameEn: "Име (английски)", nameBg: "Име (български)", minutes: "Минути",
  price: "Цена (EUR)", active: "Активна", save: "Запази", newService: "Нова услуга", saved: "Записано.",
  BAD_LOGIN: "Грешен имейл или парола.", RATE_LIMITED: "Твърде много опити. Изчакайте.",
  SLOT_UNAVAILABLE: "Този час е зает или блокиран.", HAS_APPOINTMENTS: "Има записани клиенти в този интервал.",
  INVALID_INPUT: "Проверете въведените данни.", OTHER: "Нещо се обърка.",
};
const en: typeof bg = {
  title: "Admin", email: "Email", password: "Password", signIn: "Sign in", signOut: "Sign out",
  from: "From", to: "To", search: "Search name, phone or reference", all: "All",
  today: "Today", upcoming: "Upcoming", cancelled: "Cancelled", total: "Total", revenue: "Estimated revenue",
  perDay: "Appointments per day", appointments: "Appointments", none: "No appointments.",
  CONFIRMED: "Confirmed", PENDING: "Pending", COMPLETED: "Completed", CANCELLED: "Cancelled", NO_SHOW: "No-show",
  confirm: "Confirm", complete: "Complete", cancel: "Cancel", noShow: "No-show", move: "Reschedule",
  sure: "Are you sure? Call the customer, as they are not notified.",
  walkin: "Add a walk-in", name: "Name", phone: "Phone", date: "Date", time: "Time",
  add: "Add", block: "Block hours", dayoff: "Days off", remove: "Remove",
  affected: "Booked customers to call for these days:",
  services: "Services", nameEn: "Name (English)", nameBg: "Name (Bulgarian)", minutes: "Minutes",
  price: "Price (EUR)", active: "Active", save: "Save", newService: "New service", saved: "Saved.",
  BAD_LOGIN: "Wrong email or password.", RATE_LIMITED: "Too many attempts. Please wait.",
  SLOT_UNAVAILABLE: "That time is taken or blocked.", HAS_APPOINTMENTS: "Customers are booked in that period.",
  INVALID_INPUT: "Please check the form.", OTHER: "Something went wrong.",
};

type Wire<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] };
interface Data {
  timeZone: string;
  appointments: Wire<AdminAppointment>[];
  services: AdminService[];
  barbers: { id: string; name: string; nameBg: string }[];
  blocks: Wire<Closure>[];
  daysOff: Wire<Closure>[];
}

const values = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

export function AdminPanel({ lang }: { lang: Lang }) {
  const t = lang === "bg" ? bg : en;
  const locale = lang === "bg" ? "bg-BG" : "en-GB";
  const todayIn = (zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
  const today = todayIn("Europe/Sofia");

  const [data, setData] = useState<Data>();
  const [signedOut, setSignedOut] = useState(false);
  const [range, setRange] = useState({
    from: today,
    to: new Date(Date.parse(today) + 30 * 86_400_000).toISOString().slice(0, 10),
  });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState("");

  const explain = (code: string) => (t as Record<string, string>)[code] ?? t.OTHER;

  async function api(action: string, body?: object) {
    const response = await fetch(
      `/api/admin/${action}`,
      body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    );
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 && action !== "login") setSignedOut(true);
    if (!response.ok) throw new Error(result.error?.code ?? "OTHER");
    return result;
  }

  const load = useCallback(async () => {
    try {
      setData(await api(`overview?from=${range.from}&to=${range.to}`));
      setSignedOut(false);
    } catch (e) {
      setNotice((e as Error).message === "UNAUTHORIZED" ? "" : explain((e as Error).message));
    }
  }, [range, lang]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action: string, body: object) {
    setNotice("");
    try {
      const result = await api(action, body);
      setNotice(result.affected ? `${t.affected} ${result.affected}` : t.saved);
      await load();
      return true;
    } catch (e) {
      setNotice(explain((e as Error).message));
      return false;
    }
  }

  if (signedOut) {
    return (
      <section className="admin">
        <h1>{t.title}</h1>
        {notice && <p role="alert" className="error">{notice}</p>}
        <form onSubmit={async (e) => {
          const body = values(e);
          setNotice("");
          try {
            await api("login", body);
            await load();
          } catch (error) {
            setNotice(explain((error as Error).message));
          }
        }}>
          <label>{t.email}<input name="email" type="email" required autoComplete="username" /></label>
          <label>{t.password}<input name="password" type="password" required autoComplete="current-password" /></label>
          <button className="button">{t.signIn}</button>
        </form>
      </section>
    );
  }
  if (!data) return <section className="admin"><p role="status">{notice || "…"}</p></section>;

  const zone = data.timeZone;
  const dayOf = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(value));
  const when = (value: string) =>
    new Date(value).toLocaleString(locale, { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const money = (cents: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
  const label = (item: { name: string; nameBg: string }) => (lang === "bg" && item.nameBg) || item.name;

  const live = data.appointments.filter((a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW");
  const perDay = [...live.reduce((map, a) => map.set(dayOf(a.startsAt), (map.get(dayOf(a.startsAt)) ?? 0) + 1), new Map<string, number>())];
  const most = Math.max(1, ...perDay.map(([, n]) => n));
  const stats: [string, string | number][] = [
    [t.total, data.appointments.length],
    [t.today, live.filter((a) => dayOf(a.startsAt) === today).length],
    [t.upcoming, live.filter((a) => new Date(a.startsAt) > new Date()).length],
    [t.cancelled, data.appointments.filter((a) => a.status === "CANCELLED").length],
    [t.revenue, money(live.reduce((sum, a) => sum + a.priceCents, 0))],
  ];
  const needle = query.trim().toLowerCase();
  const shown = data.appointments.filter(
    (a) =>
      (!status || a.status === status) &&
      `${a.customer.firstName} ${a.customer.lastName} ${a.customer.phone} ${a.reference}`.toLowerCase().includes(needle),
  );

  const barberSelect = (
    <select name="barberId" aria-label="Barber">
      {data.barbers.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}
    </select>
  );

  const submit = (action: string, extra: (v: Record<string, string>) => object = (v) => v) =>
    async (event: FormEvent<HTMLFormElement>) => {
      const form = event.currentTarget;
      if (await act(action, extra(values(event)))) form.reset();
    };

  const serviceForm = (s?: AdminService) => (
    <form key={s?.id ?? `new${data.services.length}`} className="row" onSubmit={async (event) => {
      const form = event.currentTarget;
      const v = values(event);
      const ok = await act("service", {
        id: s?.id, name: v.name, nameBg: v.nameBg, durationMin: Number(v.durationMin),
        priceCents: Math.round(Number(v.price) * 100), active: v.active === "on",
      });
      if (ok && !s) form.reset();
    }}>
      <label>{t.nameBg}<input name="nameBg" defaultValue={s?.nameBg} maxLength={60} /></label>
      <label>{t.nameEn}<input name="name" defaultValue={s?.name} required maxLength={60} /></label>
      <label>{t.minutes}<input name="durationMin" type="number" min={5} max={480} defaultValue={s?.durationMin ?? 30} required /></label>
      <label>{t.price}<input name="price" type="number" min={0} step="0.01" defaultValue={s ? s.priceCents / 100 : ""} required /></label>
      <label className="check"><input name="active" type="checkbox" defaultChecked={s?.active ?? true} />{t.active}</label>
      <button>{t.save}</button>
    </form>
  );

  const statusButton = (a: Wire<AdminAppointment>, next: Status, name: string) => (
    <button type="button" onClick={() => (next !== "CANCELLED" || confirm(t.sure)) && act("status", { id: a.id, status: next })}>
      {name}
    </button>
  );

  return (
    <div className="admin">
      <section>
        <h1>{t.title}</h1>
        <button type="button" className="link" onClick={async () => { await act("logout", {}); setData(undefined); setSignedOut(true); setNotice(""); }}>{t.signOut}</button>
        <div className="row">
          {(["from", "to"] as const).map((key) => (
            <label key={key}>{t[key]}<input type="date" value={range[key]} onChange={(e) => e.target.value && setRange({ ...range, [key]: e.target.value })} /></label>
          ))}
        </div>
        <dl className="stats">
          {stats.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <h2>{t.perDay}</h2>
        {perDay.map(([day, n]) => (
          <div key={day} className="bar"><span>{day.slice(5)}</span><i style={{ width: `${(n / most) * 70}%` }} />{n}</div>
        ))}
      </section>

      {notice && <p role="status" className="notice">{notice}</p>}

      <section>
        <h2>{t.appointments}</h2>
        <input aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t.all}</option>
          {(["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"] as const).map((s) => <option key={s} value={s}>{t[s]}</option>)}
        </select>
        {shown.length === 0 && <p>{t.none}</p>}
        {shown.map((a) => (
          <article key={a.id}>
            <p><strong>{when(a.startsAt)}</strong> · {label(a.service)} · {t[a.status]}</p>
            <p>
              {a.customer.firstName} {a.customer.lastName}{" "}
              {a.customer.phone && <a href={`tel:${a.customer.phone}`}>{a.customer.phone}</a>} {a.customer.email} · {a.reference}
            </p>
            {a.notes && <p>{a.notes}</p>}
            <div className="actions">
              {a.status !== "CONFIRMED" && statusButton(a, "CONFIRMED", t.confirm)}
              {a.status === "CONFIRMED" && statusButton(a, "COMPLETED", t.complete)}
              {a.status === "CONFIRMED" && statusButton(a, "NO_SHOW", t.noShow)}
              {a.status !== "CANCELLED" && statusButton(a, "CANCELLED", t.cancel)}
            </div>
            {a.status === "CONFIRMED" && (
              <form className="row" onSubmit={submit("reschedule", (v) => ({ id: a.id, ...v }))}>
                <input name="date" type="date" aria-label={t.date} required />
                <input name="time" type="time" aria-label={t.time} required />
                <button>{t.move}</button>
              </form>
            )}
          </article>
        ))}
      </section>

      <section>
        <h2>{t.walkin}</h2>
        <form className="row" onSubmit={submit("walkin")}>
          <select name="serviceId" aria-label={t.services}>
            {data.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
          </select>
          {barberSelect}
          <input name="date" type="date" aria-label={t.date} defaultValue={today} required />
          <input name="time" type="time" aria-label={t.time} required />
          <input name="firstName" placeholder={t.name} aria-label={t.name} required maxLength={60} />
          <input name="phone" type="tel" placeholder={t.phone} aria-label={t.phone} maxLength={20} />
          <button>{t.add}</button>
        </form>
      </section>

      <section>
        <h2>{t.block}</h2>
        <form className="row" onSubmit={submit("block")}>
          {barberSelect}
          <input name="date" type="date" aria-label={t.date} required />
          <label>{t.from}<input name="from" type="time" required /></label>
          <label>{t.to}<input name="to" type="time" required /></label>
          <button>{t.add}</button>
        </form>
        {data.blocks.map((b) => (
          <p key={b.id}>{when(b.from)} – {when(b.to)} <button type="button" onClick={() => act("unblock", { type: "block", id: b.id })}>{t.remove}</button></p>
        ))}
        <h2>{t.dayoff}</h2>
        <form className="row" onSubmit={submit("dayoff")}>
          {barberSelect}
          <label>{t.from}<input name="from" type="date" required /></label>
          <label>{t.to}<input name="to" type="date" required /></label>
          <button>{t.add}</button>
        </form>
        {data.daysOff.map((d) => (
          <p key={d.id}>{d.from.slice(0, 10)} – {d.to.slice(0, 10)} <button type="button" onClick={() => act("unblock", { type: "dayoff", id: d.id })}>{t.remove}</button></p>
        ))}
      </section>

      <section>
        <h2>{t.services}</h2>
        {data.services.map((s) => serviceForm(s))}
        <h3>{t.newService}</h3>
        {serviceForm()}
      </section>
    </div>
  );
}
