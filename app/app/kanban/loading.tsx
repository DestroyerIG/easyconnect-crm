import { Skeleton } from "@/components/ui/skeleton";

export default function KanbanLoading() {
  return (
    <div aria-hidden>
      <Skeleton className="h-10 w-40" />
      <Skeleton className="mt-2 h-5 w-72" />
      <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-44 w-full" />
        ))}
      </div>
    </div>
  );
}
