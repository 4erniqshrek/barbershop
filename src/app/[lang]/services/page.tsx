import { Services } from "../../../components/pages";
import type { Lang } from "../../../content/i18n";
import { repo } from "../../../server/api";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <Services lang={lang as Lang} services={await repo.services()} />;
}
