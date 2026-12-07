import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireOwner } from "@/lib/server/auth";
import { listCategories } from "@/lib/server/categories";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { CategoryRow, NewCategoryForm } from "./category-forms";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requireOwner();
  const all = await listCategories({ includeArchived: true });
  const groups = [
    { kind: "expense" as const, title: "Spending" },
    { kind: "income" as const, title: "Income" },
  ];
  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href="/settings" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Settings
      </Link>
      <PageHeader title="Categories" subtitle="Rename, add or hide. Hidden categories keep their history." />
      <div className="flex flex-col gap-8">
        {groups.map((g) => (
          <section key={g.kind}>
            <SectionTitle>{g.title}</SectionTitle>
            <Card className="flex flex-col gap-1 p-2">
              {all
                .filter((c) => c.kind === g.kind)
                .map((c) => (
                  <CategoryRow key={c.id} category={c} />
                ))}
              <NewCategoryForm kind={g.kind} />
            </Card>
          </section>
        ))}
      </div>
    </div>
  );
}
