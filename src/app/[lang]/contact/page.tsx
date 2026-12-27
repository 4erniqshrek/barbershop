import { Contact } from "../../../components/pages";
import type { Lang } from "../../../content/i18n";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <Contact lang={lang as Lang} />;
}
