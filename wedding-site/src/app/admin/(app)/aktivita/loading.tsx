import { Bone, CardBone, LinesBone, SkeletonPage } from "@/components/admin/Skeletons";

/** Aktivita while it loads: the person filter and a day of entries. */
export default function ActivityLoading() {
  return (
    <SkeletonPage title="Aktivita" sub={2} narrow className="max-w-3xl">
      <div aria-hidden="true" className="flex h-12 w-fit gap-1 rounded-full bg-muted p-0.5 md:h-9">
        {["w-24 bg-card", "w-18", "w-18", "w-20"].map((w, i) => (
          <Bone key={i} className={`h-full rounded-full ${w}`} />
        ))}
      </div>
      <CardBone>
        <Bone className="h-3 w-28" />
        <LinesBone n={5} tall />
      </CardBone>
    </SkeletonPage>
  );
}
