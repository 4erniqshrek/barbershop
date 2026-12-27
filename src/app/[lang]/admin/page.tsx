import { AdminPanel } from "../../../components/AdminPanel";
import type { Lang } from "../../../content/i18n";

export const metadata = { robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <AdminPanel lang={lang as Lang} />;
}
