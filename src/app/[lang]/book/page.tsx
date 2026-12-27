import { BookingWizard } from "../../../components/BookingWizard";
import type { Lang } from "../../../content/i18n";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <BookingWizard lang={lang as Lang} />;
}
