import { NotFoundCard, PlainFrame } from "@/components/StatusPage";

export const metadata = { title: "Page not found · Dev Tower" };

export default function NotFound() {
  return (
    <PlainFrame>
      <NotFoundCard />
    </PlainFrame>
  );
}
