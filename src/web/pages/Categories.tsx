import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { api } from "../lib/api";
import { useLocale, type Locale } from "../lib/i18n/context";
import type { Category, CategoryKind } from "../lib/types";

type Tree = { parent: Category; children: Category[] }[];

function buildTree(
  categories: Category[],
  kind: CategoryKind,
  labelFor: (c: Category) => string,
  locale: Locale,
): Tree {
  const byLabel = (a: Category, b: Category) => labelFor(a).localeCompare(labelFor(b), locale);
  const top = categories.filter((c) => c.kind === kind && !c.parent_id).sort(byLabel);
  return top.map((parent) => ({
    parent,
    children: categories.filter((c) => c.kind === kind && c.parent_id === parent.id).sort(byLabel),
  }));
}

function AddCategoryForm({
  kind,
  onCreated,
}: {
  kind: CategoryKind;
  onCreated: () => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-ink-muted hover:bg-surface-raised"
      >
        <Plus className="size-4" aria-hidden /> {t("categories.addCategory")}
      </button>
    );
  }

  async function submit() {
    if (!name.trim()) return;
    setBusy(true);
    await api.post("/categories", { name: name.trim(), kind });
    setBusy(false);
    setName("");
    setOpen(false);
    onCreated();
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border p-2">
      <input
        autoFocus
        className="flex-1 rounded-lg border border-border px-2 py-1 text-sm"
        placeholder={t("categories.namePlaceholder")}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
      />
      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="rounded-lg bg-brand px-3 py-1 text-sm font-medium text-brand-ink disabled:opacity-50"
      >
        {t("common.add")}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-muted">
        {t("common.cancel")}
      </button>
    </div>
  );
}

function AddSubcategoryForm({
  parent,
  onCreated,
}: {
  parent: Category;
  onCreated: () => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-ink-muted hover:bg-surface-raised"
      >
        <Plus className="size-3" aria-hidden /> {t("categories.addSubcategory")}
      </button>
    );
  }

  async function submit() {
    if (!name.trim()) return;
    setBusy(true);
    await api.post("/categories", { name: name.trim(), kind: parent.kind, parent_id: parent.id });
    setBusy(false);
    setName("");
    setOpen(false);
    onCreated();
  }

  return (
    <div className="flex items-center gap-1 rounded-full border border-border px-1 py-1">
      <input
        autoFocus
        className="w-32 rounded-full border-0 px-2 py-0.5 text-xs focus:outline-none"
        placeholder={t("categories.namePlaceholder")}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
      />
      <button type="button" disabled={busy} onClick={submit} className="text-xs font-medium text-brand">
        {t("common.add")}
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-ink-muted">
        ✕
      </button>
    </div>
  );
}

function CategorySection({ kind, tree, onChange }: { kind: CategoryKind; tree: Tree; onChange: () => void }) {
  const { t, categoryLabel } = useLocale();

  async function toggleArchive(category: Category) {
    await api.patch(`/categories/${category.id}`, { archived: !category.archived });
    onChange();
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t(kind === "income" ? "categories.income" : "categories.expense")}</h2>
      </div>
      <div className="space-y-3">
        {tree.map(({ parent, children }) => (
          <div key={parent.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`font-medium ${parent.archived ? "text-ink-muted line-through" : ""}`}>
                  {categoryLabel(parent)}
                </span>
                <span className="rounded-full bg-surface-alt px-2 py-0.5 text-[11px] text-ink-muted">
                  {t(parent.name_key ? "categories.default" : "categories.custom")}
                </span>
              </div>
              {!parent.name_key && (
                <button
                  type="button"
                  onClick={() => toggleArchive(parent)}
                  className="text-ink-muted hover:text-brand"
                  title={t(parent.archived ? "categories.unarchive" : "categories.archive")}
                >
                  {parent.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {children.map((child) => (
                <span
                  key={child.id}
                  className={`group flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs ${
                    child.archived ? "text-ink-muted line-through" : ""
                  }`}
                >
                  {categoryLabel(child)}
                  {!child.name_key && (
                    <button type="button" onClick={() => toggleArchive(child)} className="text-ink-muted hover:text-brand">
                      {child.archived ? <ArchiveRestore className="size-3" /> : <Archive className="size-3" />}
                    </button>
                  )}
                </span>
              ))}
              <AddSubcategoryForm parent={parent} onCreated={onChange} />
            </div>
          </div>
        ))}
        <AddCategoryForm kind={kind} onCreated={onChange} />
      </div>
    </section>
  );
}

export default function Categories() {
  const { t, locale, categoryLabel } = useLocale();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  function load() {
    void api.get<Category[]>(`/categories${showArchived ? "?archived=1" : ""}`).then(setCategories);
  }

  useEffect(load, [showArchived]);

  if (!categories) return <p className="text-sm text-ink-muted">{t("common.loading")}</p>;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("categories.title")}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t("categories.subtitle")}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          {t("categories.showArchived")}
        </label>
      </div>

      <CategorySection kind="expense" tree={buildTree(categories, "expense", categoryLabel, locale)} onChange={load} />
      <CategorySection kind="income" tree={buildTree(categories, "income", categoryLabel, locale)} onChange={load} />
    </div>
  );
}
