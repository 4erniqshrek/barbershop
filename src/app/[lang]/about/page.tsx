import { About } from "../../../components/pages";
import type { Lang } from "../../../content/i18n";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <About lang={lang as Lang} />;
}
