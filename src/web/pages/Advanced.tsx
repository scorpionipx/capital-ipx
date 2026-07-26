import { Link } from "react-router-dom";
import { ChevronRight, Wand2 } from "lucide-react";
import { useLocale } from "../lib/i18n/context";

const SECTIONS = [
  { to: "/advanced/rules", titleKey: "advanced.rules", hintKey: "advanced.rulesHint", Icon: Wand2 },
] as const;

export default function Advanced() {
  const { t } = useLocale();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("advanced.title")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("advanced.subtitle")}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {SECTIONS.map(({ to, titleKey, hintKey, Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-5 hover:bg-surface-raised"
          >
            <Icon className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
            <div className="flex-1">
              <h2 className="font-medium">{t(titleKey)}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t(hintKey)}</p>
            </div>
            <ChevronRight className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
