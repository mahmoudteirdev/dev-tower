import { InShell, NotFoundCard } from "@/components/StatusPage";

export const metadata = { title: "Page not found · Dev Tower" };

export default function NotFound() {
  return (
    <InShell>
      <NotFoundCard />
    </InShell>
  );
}
